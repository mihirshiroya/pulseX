import assert from "node:assert/strict";
import test from "node:test";
import { create } from "../apps/api/server";
import { pool } from "../packages/db";
import type { Snapshot } from "../packages/contracts/insights";

test("bounded market history aligns sparse intervals, handles ties and excludes drafts", async (t) => {
	const app = await create();
	await app.listen(0, "127.0.0.1");
	t.after(() => app.close());
	const url = await app.getUrl();
	const [a, b, c, d] = Array.from({ length: 4 }, () => crypto.randomUUID());
	await pool.query(
		"insert into markets(id,title,rule,closes,status) select id,id,'Test',now()+interval '1 day',case when id=$2 then 'draft' else 'active' end from unnest($1::text[]) id",
		[[a, b, c, d], d],
	);
	const end = "2024-02-29T01:00:00.123456Z";
	async function add(
		id: string,
		seq: number,
		price: number,
		qty: number,
		secondsAgo: number,
	) {
		await pool.query(
			"insert into trades(market,seq,kind,price,qty,at) values($1,$2,'MINT',$3,$4,$5::timestamptz-$6*interval '1 second')",
			[id, seq, price, qty, end, secondsAgo],
		);
	}
	await add(a, 1, 10, 5, 3600);
	await add(a, 2, 60, 1, 60);
	await add(a, 3, 40, 2, 30);
	await add(a, 4, 75, 1, 0);
	await add(a, 5, 50, 3, 0);
	await add(b, 1, 30, 1, 120);
	await add(b, 2, 80, 1, -0.000001);
	const get = (id: string, query = "") =>
		fetch(url + "/markets/" + id + "/insights?" + query);
	const res = await get(a, "compare=" + b + "&compare=" + c);
	assert.equal(res.status, 200);
	const snapshot: Snapshot = await res.json();
	assert.equal(snapshot.end, end);
	assert.ok(
		seriesCsv(snapshot, snapshot.series, "YES").includes(
			"2024-02-29T00:59:00.123456Z,2024-02-29T01:00:00.123456Z,40,75,40,50",
		),
	);
	assert.equal(snapshot.count, 60);
	assert.deepEqual(
		snapshot.series.map((s) => s.id),
		[a, b, c],
	);
	assert.deepEqual(
		snapshot.series[0].bars.map((r) => r.slot),
		[58, 59],
	);
	assert.deepEqual(snapshot.series[0].bars[1], {
		slot: 59,
		open: 40,
		high: 75,
		low: 40,
		close: 50,
		volume: 6,
		trades: 3,
		value: 305,
	});
	assert.deepEqual(
		snapshot.series[1].bars.map((r) => r.slot),
		[57],
	);
	assert.deepEqual(snapshot.series[2].bars, []);
	assert.equal((await (await get(c)).json()).anchored, false);
	assert.deepEqual(
		(await (await get(a, "anchor=now")).json()).series[0].bars,
		[],
	);
	for (const [range, seconds, count] of [
		["24h", 900, 96],
		["7d", 3600, 168],
	]) {
		const response = await (await get(a, "range=" + range)).json();
		assert.deepEqual([response.seconds, response.count], [seconds, count]);
	}
	assert.equal((await get(d)).status, 404);
	assert.equal((await get(a, "compare=" + d)).status, 404);
	for (const q of [
		"range=all",
		"anchor=bad",
		"compare=" + a,
		"compare=" + b + "&compare=" + c + "&compare=" + d,
	])
		assert.equal((await get(a, q)).status, 400);
});

import {
	priceSide,
	summarize,
	intervalEnd,
} from "../apps/web/app/insights/model";
test("NO reverses highs and lows, VWAP weights by shares and empty markets have no price", () => {
	const bar = {
		slot: 0,
		open: 40,
		low: 30,
		high: 55,
		close: 50,
		value: 170,
		volume: 4,
		trades: 4,
	};
	const second = {
		slot: 2,
		open: 60,
		high: 60,
		low: 60,
		close: 60,
		value: 360,
		volume: 6,
		trades: 1,
	};
	assert.deepEqual(priceSide(bar, "NO"), {
		...bar,
		open: 60,
		low: 45,
		high: 70,
		close: 50,
		value: 230,
	});
	assert.deepEqual(summarize([bar, second]), {
		close: 60,
		change: 20,
		low: 30,
		high: 60,
		vwap: 53,
		volume: 10,
		trades: 5,
	});
	assert.equal(
		summarize([bar, second].map((b) => priceSide(b, "NO")))?.vwap,
		47,
	);
	assert.equal(summarize([]), null);
	const snapshot = {
		end: "2024-03-01T00:00:00.000Z",
		asOf: "",
		anchored: true,
		seconds: 60,
		count: 60,
		series: [],
	};
	assert.equal(
		intervalEnd(snapshot, -1).toISOString(),
		"2024-02-29T23:00:00.000Z",
	);
});

import { seriesCsv, project } from "../apps/web/app/insights/model";
test("export uses UTC slot boundaries, neutralizes text and preserves sparse NO candles", () => {
	const snapshot: Snapshot = {
		count: 3,
		seconds: 60,
		end: "2026-03-01T00:00:00Z",
		asOf: "",
		anchored: true,
		series: [
			{
				title: '=Test,"A"',
				id: "a",
				bars: [
					{
						slot: 1,
						open: 40,
						high: 55,
						low: 40,
						close: 55,
						volume: 2,
						trades: 2,
						value: 95,
					},
				],
			},
		],
	};
	const text = seriesCsv(snapshot, project(snapshot, "NO", 2), "NO");
	assert.equal(text.trim().split("\r\n").length, 2);
	assert.ok(
		text.includes(
			`"'=Test,""A""",NO,2026-02-28T23:58:00.000Z,2026-02-28T23:59:00.000Z,60,60,45,45,2,2,52.5000`,
		),
	);
});

test("replay hides future prices, volumes and whole markets until their first interval", () => {
	const candle = (slot: number, price: number) => ({
		slot,
		open: price,
		close: price,
		low: price,
		high: price,
		volume: 1,
		trades: 1,
		value: price,
	});
	const snapshot: Snapshot = {
		end: "2026-03-01T00:00:00Z",
		asOf: "",
		anchored: true,
		count: 60,
		seconds: 60,
		series: [
			{ id: "a", title: "Early", bars: [candle(1, 35), candle(59, 90)] },
			{ id: "b", title: "Late", bars: [candle(57, 75)] },
		],
	};
	const empty = project(snapshot, "YES", 0);
	assert.ok(empty.every((s) => !s.bars.length));
	const visible = project(snapshot, "NO", 56);
	assert.deepEqual(summarize(visible[0].bars), {
		high: 65,
		low: 65,
		close: 65,
		change: 0,
		trades: 1,
		volume: 1,
		vwap: 65,
	});
	assert.equal(summarize(visible[1].bars), null);
	assert.ok(!seriesCsv(snapshot, visible, "NO").includes("Late"));
	assert.equal(project(snapshot, "YES", 57)[1].bars[0].close, 75);
	assert.equal(summarize(snapshot.series[0].bars)?.high, 90);
});
