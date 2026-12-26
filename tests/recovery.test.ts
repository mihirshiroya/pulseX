import { pool } from "../packages/db";
import test from "node:test";
import assert from "node:assert/strict";
import { execute, executeBatch } from "../apps/engine/service";
test("recover from disk, repeat input, close once", async () => {
	const marketId = crypto.randomUUID();
	await pool.query("select 1");
	const cmd = {
		marketId,
		command: 1,
		timestamp: new Date().toISOString(),
		id: "a",
		userId: "a",
		price: 60,
		qty: 5,
		action: "BUY",
		outcome: "YES",
		tif: "GTC",
		type: "PlaceOrder",
	} as const;
	assert.equal((await execute(cmd, "0"))[0].seq, 1);
	assert.deepEqual(await execute(cmd, "0"), []);
	assert.deepEqual(await execute({ ...cmd, command: 2 }, "1"), []);
	const close = { ...cmd, type: "CloseMarket", command: 3 } as const;
	assert.deepEqual(
		(await execute(close, "2")).map((e) => e.type),
		["CANCELLED", "CLOSED"],
	);
	assert.deepEqual(await execute(close, "3"), []);
	await pool.query("delete from outbox where market=$1", [marketId]);
});
test("batch replay and redelivery after snapshot", async () => {
	const marketId = crypto.randomUUID();
	const event = {
		marketId,
		command: 1,
		timestamp: new Date().toISOString(),
		id: "a",
		userId: "a",
		price: 50,
		qty: 2,
		action: "BUY",
		outcome: "YES",
		tif: "GTC",
		type: "PlaceOrder",
	} as const;
	const items = [
		{ event, offset: "9" },
		{
			event: { ...event, id: "b", userId: "b", outcome: "NO" as const },
			offset: "10",
		},
	];
	assert.deepEqual(
		(await executeBatch(items)).map((e) => e.type),
		["RESTED", "TRADE"],
	);
	assert.deepEqual(await executeBatch(items), []);
	assert.deepEqual(
		await executeBatch(items.map((i, k) => ({ ...i, offset: String(11 + k) }))),
		[],
	);
	assert.equal(
		(await pool.query("select * from outbox where market=$1", [marketId]))
			.rowCount,
		2,
	);
});
