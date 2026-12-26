import { settleBatch } from "../apps/worker/settle";
import { place } from "../apps/api/orders";
import { tx, postTransaction, pool } from "../packages/db";
import { relay } from "../apps/worker/relay";
import test from "node:test";
import assert from "node:assert/strict";
test("duplicate intake, outbox rollback and closed market", async () => {
	const user = crypto.randomUUID(),
		market = crypto.randomUUID();
	await tx(async (c) => {
		await c.query("insert into users(id,email) values($1,$1)", [user]);
		await postTransaction(c, "issuer", user, 100, "grant");
		await c.query(
			"insert into markets(id,title,rule,closes,status) values($1,'test','test',now()+interval '1 minute','active')",
			[market],
		);
	});
	const o = {
		market,
		action: "BUY",
		outcome: "YES",
		price: 50,
		qty: 2,
		tif: "GTC",
	};
	const rows = await Promise.all(
		Array.from({ length: 10 }, () => place(user, "key", o)),
	);
	assert.equal(new Set(rows.map((r) => r.id)).size, 1);
	const event = {
		type: "CANCELLED",
		marketId: market,
		orderId: rows[0].id,
		seq: 1,
	};
	await assert.rejects(
		settleBatch([event, { ...event, seq: 3 }]),
		/sequence gap/,
	);
	assert.equal(
		(await pool.query("select balance from accounts where id=$1", [user]))
			.rows[0].balance,
		"0",
	);
	assert.equal(
		(await pool.query("select * from processed where market=$1", [market]))
			.rowCount,
		0,
	);
	await assert.rejects(
		relay(async () => {
			throw Error("disconnect");
		}),
		/disconnect/,
	);
	assert.equal(
		(
			await pool.query("select * from outbox where market=$1 and not sent", [
				market,
			])
		).rowCount,
		1,
	);
	await pool.query("update markets set status='paused' where id=$1", [market]);
	await assert.rejects(place(user, "new", o));
});
test("competing keys, mismatched retries and failed holds roll back", async () => {
	const user = crypto.randomUUID(),
		market = crypto.randomUUID();
	await tx(async (c) => {
		await c.query("insert into users(id,email) values($1,$1)", [user]);
		await postTransaction(c, "issuer", user, 25, "grant");
		await c.query(
			"insert into markets(id,title,rule,closes,status) values($1,'load','test',now()+interval '1 minute','active')",
			[market],
		);
	});
	const order = {
		market,
		action: "BUY",
		outcome: "YES",
		price: 1,
		qty: 1,
		tif: "GTC",
	};
	const results = await Promise.allSettled(
		Array.from({ length: 100 }, (_, i) => place(user, String(i), order)),
	);
	assert.equal(results.filter((r) => r.status === "fulfilled").length, 25);
	const row = (
		await pool.query("select key from orders where userid=$1", [user])
	).rows[0];
	await assert.rejects(
		place(user, row.key, { ...order, price: 2 }),
		/key conflict/,
	);
	for (const table of ["orders", "outbox"])
		assert.equal(
			(
				await pool.query("select * from " + table + " where market=$1", [
					market,
				])
			).rowCount,
			25,
		);
});
test("settlement foreign key checks do not stall unrelated reservations", async () => {
	const user = crypto.randomUUID(),
		market = crypto.randomUUID();
	await tx(async (c) => {
		await c.query("insert into users(id,email) values($1,$1)", [user]);
		await postTransaction(c, "issuer", user, 100, "grant");
		await c.query(
			"insert into markets(id,title,rule,closes,status) values($1,'concurrency','test',now()+interval '1 hour','active')",
			[market],
		);
	});
	await tx(async (c) => {
		await c.query(
			"insert into positions(userid,market,outcome) values($1,$2,'NO')",
			[user, market],
		);
		await tx(async (other) => {
			await other.query("set local lock_timeout='1s'");
			await other.query(
				"select * from accept_order($1,'other',$2,'BUY','YES',50,1,'GTC')",
				[user, market],
			);
		});
	});
});
test("a failed order cannot roll back a valid sibling in the same batch", async () => {
	const uid = crypto.randomUUID(),
		market = crypto.randomUUID();
	await tx(async (c) => {
		await c.query("insert into users(id,email) values($1,$1)", [uid]);
		await postTransaction(c, "issuer", uid, 50, "grant");
		await c.query(
			"insert into markets(id,title,rule,closes,status) values($1,'batch','test',now()+interval '1 hour','active')",
			[market],
		);
	});
	const o = {
		market,
		action: "BUY",
		outcome: "YES",
		price: 50,
		qty: 1,
		tif: "GTC",
	};
	const results = await Promise.allSettled([
		place(uid, "oversize", { ...o, qty: 2 }),
		place(uid, "valid", o),
	]);
	assert.deepEqual(
		results.map((r) => r.status),
		["rejected", "fulfilled"],
	);
	assert.equal(
		(
			await pool.query("select count(*)::int n from orders where userid=$1", [
				uid,
			])
		).rows[0].n,
		1,
	);
});
