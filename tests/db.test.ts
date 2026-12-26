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
