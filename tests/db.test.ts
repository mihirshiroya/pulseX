import { tx, postTransaction, pool } from "../packages/db";
import test from "node:test";
import assert from "node:assert/strict";
test("100 parallel reserves cannot overdraw", async () => {
	const id = crypto.randomUUID();
	await tx((c) => postTransaction(c, "issuer", id, 50, "grant"));
	const results = await Promise.allSettled(
		Array.from({ length: 100 }, () =>
			tx((c) => postTransaction(c, id, "hold:" + id, 1, "reserve")),
		),
	);
	assert.equal(results.filter((r) => r.status === "fulfilled").length, 50);
	assert.equal(
		(await pool.query("select balance from accounts where id=$1", [id])).rows[0]
			.balance,
		"0",
	);
	assert.equal(
		(await pool.query("select sum(amount) as net from ledger")).rows[0].net,
		"0",
	);
	await assert.rejects(
		pool.query("update ledger set amount=1 where account=$1", [id]),
		/immutable/,
	);
});

test("ordered wallet updates roll back a provisional credit and serialize opposing moves", async () => {
	const key = crypto.randomUUID();
	const escrow = "escrow:" + key,
		hold = "hold:" + key;
	// The destination sorts first. The later failed debit must undo its insert.
	await assert.rejects(
		tx((c) => postTransaction(c, hold, escrow, 1, "mint")),
		/insufficient credits/,
	);
	assert.equal(
		(
			await pool.query("select from accounts where id=any($1)", [
				[escrow, hold],
			])
		).rowCount,
		0,
	);
	await tx(async (c) => {
		await postTransaction(c, "issuer", escrow, 50, "grant");
		await postTransaction(c, "issuer", hold, 50, "grant");
	});
	await Promise.all(
		Array.from({ length: 60 }, (_, i) =>
			tx((c) =>
				i % 2
					? postTransaction(c, escrow, hold, 1, "release")
					: postTransaction(c, hold, escrow, 1, "mint"),
			),
		),
	);
	const { rows } = await pool.query(
		"select a.balance,sum(l.amount) as net from accounts a join ledger l on a.id=l.account where a.id=any($1) group by a.id",
		[[escrow, hold]],
	);
	assert.deepEqual(rows, [
		{ balance: "50", net: "50" },
		{ balance: "50", net: "50" },
	]);
});
