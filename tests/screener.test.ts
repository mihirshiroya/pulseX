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

test("private screens validate criteria, enforce ownership and serialize concurrent saves at the cap", async (t) => {
	const app = await create();
	await app.listen(0, "127.0.0.1");
	t.after(() => app.close());
	const base = await app.getUrl();
	const path = base + "/me/screens";
	async function register() {
		const r = await fetch(base + "/auth/register", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				email: crypto.randomUUID() + "@example.org",
				password: crypto.randomUUID(),
			}),
		});
		assert.equal(r.status, 200);
		const { token } = await r.json();
		return {
			authorization: "Bearer " + token,
			"Content-Type": "application/json",
		};
	}
	const a = await register(),
		b = await register();
	const save = (name: string, criteria: object = defaults) =>
		fetch(path, {
			method: "POST",
			headers: a,
			body: JSON.stringify({ name, criteria }),
		});
	assert.equal((await fetch(path)).status, 401);
	for (const invalid of [
		{ min: 61, max: 60 },
		{ side: "VOID" },
		{ order: "invalid" },
		{ savedOnly: 1 },
		{ query: "x".repeat(161) },
		{ volume: -1 },
		{ userid: "other" },
	]) {
		assert.equal((await save("bad", { ...defaults, ...invalid })).status, 400);
	}
	const created = await save("  High volume ");
	assert.equal(created.status, 201);
	const entry = await created.json();
	assert.deepEqual(entry.criteria, defaults);
	assert.equal(entry.name, "High volume");
	assert.equal((await save("HIGH VOLUME")).status, 409);
	assert.deepEqual(await (await fetch(path, { headers: b })).json(), []);
	const remove = (headers: typeof a) =>
		fetch(path + "/" + entry.id, { method: "DELETE", headers });
	assert.equal((await remove(b)).status, 404);
	const batch = await Promise.all(
		Array.from({ length: 20 }, (_, i) => save("Screen " + i)),
	);
	assert.equal(batch.filter((r) => r.status === 201).length, 19);
	assert.equal(batch.filter((r) => r.status === 409).length, 1);
	const list = await fetch(path, { headers: a });
	assert.match(list.headers.get("cache-control") ?? "", /private, no-store/);
	assert.equal((await list.json()).length, 20);
	assert.equal((await remove(a)).status, 200);
	assert.equal((await remove(a)).status, 404);
	assert.equal((await save("High volume")).status, 201);
});

import { resultsCSV, deadlinesICS } from "../apps/web/app/screener/export";
test("exports neutralize spreadsheet text and calendar markup, fold Unicode and skip elapsed events and reminders", () => {
	const title = '=HYPERLINK("a"),test; 🪐'.repeat(5) + "\r\nBEGIN:VALARM";
	const row = {
		id: "a",
		title,
		closes: "2030-01-01T12:30:00.000Z",
		last: null,
		open: null,
		high: null,
		low: null,
		trend: [],
		volume: 0,
		trades: 0,
	};
	const now = new Date("2030-01-01T12:00:00Z");
	const text = resultsCSV([row], now.toISOString(), defaults);
	assert.ok(text.includes(`"'=HYPERLINK(""a"")`));
	assert.ok(text.endsWith(",24h,YES,,,,,,0,0\r\n"));
	const calendar = deadlinesICS(
		[
			row,
			{ ...row, id: "b", closes: "2030-01-01T14:00:00Z" },
			{ ...row, id: "c", closes: now.toISOString() },
		],
		now,
		60,
	);
	assert.equal(calendar.events, 2);
	assert.equal(calendar.alarms, 1);
	assert.equal(calendar.file.match(/^BEGIN:VALARM/gm)?.length, 1);
	assert.ok(
		calendar.file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75),
	);
	const unfolded = calendar.file.replaceAll("\r\n ", "");
	assert.ok(unfolded.includes("\\,test\\; 🪐"));
	assert.ok(unfolded.includes("\\nBEGIN:VALARM"));
	assert.ok(unfolded.includes("DTSTART:20300101T123000Z"));
	assert.ok(unfolded.includes("TRIGGER:-PT60M"));
	assert.equal(deadlinesICS([row], now, 0).alarms, 0);
});
