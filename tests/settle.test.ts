import { performanceTable, ranks } from "../apps/api/analytics";
import { tx, postTransaction, pool } from "../packages/db";
import { settle, resolve } from "../apps/worker/settle";
import { place } from "../apps/api/orders";
import { Book } from "../apps/engine/book";
import test from "node:test";
import assert from "node:assert/strict";
test("mint, transfer, burn, improvement, replay, close and payout", async () => {
	const a = crypto.randomUUID(),
		b = crypto.randomUUID(),
		d = crypto.randomUUID(),
		market = crypto.randomUUID();
	await tx(async (c) => {
		for (const id of [a, b, d]) {
			await c.query("insert into users(id,email) values($1,$1)", [id]);
			await postTransaction(c, "issuer", id, 500, "grant");
		}
		await c.query(
			"insert into markets(id,title,rule,closes,status) values($1,'pair','test',now()+interval '1 minute','active')",
			[market],
		);
	});
	const book = new Book();
	async function order(
		userId: string,
		action: string,
		outcome: string,
		price: number,
		qty = 1,
	) {
		const o = await place(userId, crypto.randomUUID(), {
			market,
			action,
			outcome,
			price,
			qty,
			tif: "GTC",
		});
		for (const event of book.place({ ...o, userId })) {
			await settle({ ...event, marketId: market });
			await settle({ ...event, marketId: market });
		}
	}
	async function balance(id: string) {
		return Number(
			(await pool.query("select balance from accounts where id=$1", [id]))
				.rows[0].balance,
		);
	}
	await order(a, "BUY", "YES", 60, 2);
	await order(b, "BUY", "NO", 50, 2);
	assert.equal(await balance(b), 420);
	assert.equal(await balance("escrow:" + market), 200);
	await order(a, "SELL", "YES", 65);
	await order(d, "BUY", "YES", 70);
	assert.equal(await balance(a), 445);
	await order(d, "SELL", "YES", 65);
	await order(b, "SELL", "NO", 35);
	assert.equal(await balance("escrow:" + market), 100);
	await order(a, "BUY", "YES", 10);
	await pool.query("update markets set status='closed' where id=$1", [market]);
	for (const e of book.close()) await settle({ ...e, marketId: market });
	for (let i = 0; i < 2; i++)
		await tx((c) => resolve(c, market, "YES", "test result"));
	assert.equal(await balance(a), 545);
	const scores = await performanceTable();
	const board = await ranks();
	for (const score of scores)
		assert.equal(board.find((r) => r.user === score.user)?.total, score.total);
	assert.deepEqual(scores, await performanceTable());
	assert.equal(scores.find((r) => r.user === a)?.realized, 45);
	assert.equal(
		scores.reduce((s, r) => s + r.total, 0),
		0,
	);
	assert.equal(await balance("escrow:" + market), 0);
});
