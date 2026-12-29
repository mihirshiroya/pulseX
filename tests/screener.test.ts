import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../packages/db";
import { create } from "../apps/api/server";
import type { Scan } from "../packages/contracts/screener";
test("screener restricts eligibility, handles tied trades, gaps, and empty windows", async (t) => {
	const app = await create();
	await app.listen(0, "127.0.0.1");
	t.after(() => app.close());
	const root = (await app.getUrl()) + "/markets/discovery/screen";
	const ids: string[] = Array.from({ length: 5 }, () => crypto.randomUUID());
	const [id, quiet] = ids;
	await pool.query(
		`insert into markets(id,title,rule,status,closes)
 select id,id,'test',state,now()+case when id=$3 then -interval '1 day' else interval '1 day' end
 from unnest($1::text[],$2::text[]) t(id,state)`,
		[ids, ["active", "active", "paused", "draft", "active"], ids[4]],
	);
	await pool.query(
		`insert into trades(market,seq,kind,price,qty,at)
 select $1,seq,'MINT',price,qty,now()-age*interval '1 minute' from (values
 (1,99,7,1600),(2,22,3,100),(3,60,1,46),(4,75,3,2),(5,50,2,2),(6,44,1,-10)
 ) t(seq,price,qty,age)`,
		[id],
	);
	async function read(range: string) {
		const result = await fetch(root + "?range=" + range);
		assert.equal(result.status, 200);
		const s: Scan = await result.json();
		assert.equal(s.range, range);
		return s.rows.filter((r) => ids.includes(r.id));
	}
	const rows = await read("1h");
	assert.deepEqual(
		rows.map((r) => r.id),
		[id, quiet],
	);
	const { open, last, high, low, volume, trades, trend } = rows[0];
	assert.deepEqual(
		[open, last, high, low, volume, trades],
		[60, 50, 75, 50, 6, 3],
	);
	assert.deepEqual(
		trend.map((p) => p.price),
		[60, 50],
	);
	assert.ok(trend[1].slot - trend[0].slot > 1);
	assert.equal(rows[1].last, null);
	assert.deepEqual(rows[1].trend, []);
	assert.equal(rows[1].volume, 0);
	assert.equal((await read("24h"))[0].open, 22);
	assert.equal((await read("7d"))[0].volume, 16);
	assert.equal((await fetch(root + "?range=all")).status, 400);
});

import { screen } from "../apps/web/app/screener/model";
import { defaults } from "../packages/contracts/screener";
test("screening inverts NO extremes, separates missing data and combines close and activity criteria", () => {
	const base = {
		id: "a",
		title: "Cup",
		closes: "2026-01-02T00:00:00Z",
		open: 70,
		last: 40,
		high: 75,
		low: 20,
		volume: 10,
		trades: 4,
		trend: [{ slot: 1, price: 40 }],
	};
	const data: Scan = {
		range: "24h",
		asOf: "2026-01-01T00:00:00Z",
		rows: [
			base,
			{
				...base,
				id: "b",
				title: "Rocket",
				open: 45,
				last: 51,
				closes: "2026-01-03T00:00:00Z",
			},
			{
				...base,
				id: "c",
				open: null,
				last: null,
				high: null,
				low: null,
				volume: 0,
				trades: 0,
				trend: [],
			},
		],
	};
	const result = screen(
		data,
		{
			...defaults,
			side: "NO",
			query: " cUp ",
			savedOnly: true,
			direction: "Rising",
			min: 60,
			max: 60,
			volume: 10,
			deadline: "Within 24h",
		},
		["a"],
	);
	assert.deepEqual(result.visible, [
		{
			...base,
			open: 30,
			last: 60,
			high: 80,
			low: 25,
			trend: [{ slot: 1, price: 60 }],
		},
	]);
	for (const order of ["Nearest 50%", "Top gainers", "Highest price"] as const)
		assert.deepEqual(
			screen(data, { ...defaults, order }, []).visible.map((r) => r.id),
			["b", "a", "c"],
		);
	assert.equal(
		screen(data, { ...defaults, direction: "No trades" }, []).visible[0].id,
		"c",
	);
	assert.equal(
		screen(data, { ...defaults, direction: "Unchanged" }, []).visible.length,
		0,
	);
});
