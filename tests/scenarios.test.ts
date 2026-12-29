import assert from "node:assert/strict";
import test from "node:test";
import { exposure } from "../apps/web/app/scenarios/model";
const positions = [
	{ market: "cup", outcome: "NO", qty: 4, reserved: 2 },
	{ market: "cup", outcome: "YES", qty: 6 },
	{ market: "launch", outcome: "NO", qty: 3 },
];
test("payout range counts reserved shares and offsets pairs only within the same market", () => {
	const e = exposure(positions);
	assert.deepEqual([e.low, e.high, e.swing], [400, 900, 500]);
	assert.deepEqual(
		e.rows.map((r) => [r.id, r.pairs, r.net, r.weight, r.reserved]),
		[
			["launch", 0, -3, 60, 0],
			["cup", 4, 2, 40, 2],
		],
	);
	assert.deepEqual(e.rows[1].payout, { YES: 600, NO: 400, VOID: 500 });
	assert.deepEqual(exposure([]), { rows: [], low: 0, high: 0, swing: 0 });
});
test("all three payouts match per-share settlement and stay within range", () => {
	for (let y = 0; y <= 20; y++)
		for (let n = 0; n <= 20; n++) {
			const { rows, low, high } = exposure([
				{ market: "m", outcome: "YES", qty: y },
				{ market: "m", outcome: "NO", qty: n },
			]);
			if (!rows.length) continue;
			const r = rows[0];
			assert.deepEqual(Object.values(r.payout), [
				100 * y,
				100 * n,
				50 * (y + n),
			]);
			assert.equal(low, Math.min(...Object.values(r.payout)));
			assert.equal(high, Math.max(...Object.values(r.payout)));
			assert.equal(r.weight, y === n ? 0 : 100);
		}
});
import { compare, preset, pick } from "../apps/web/app/scenarios/model";
test("scenario presets follow each side, and custom choices isolate a copied case", () => {
	const { rows, low, high } = exposure(positions);
	const a = preset("Minimum"),
		b = preset("Maximum");
	const base = compare(rows, a, b);
	assert.deepEqual([base.totalA, base.totalB, base.delta], [low, high, 500]);
	const changed = compare(rows, b, pick(b, "launch", "VOID"));
	assert.deepEqual(
		[changed.totalA, changed.totalB, changed.delta],
		[900, 750, -150],
	);
	assert.equal(
		changed.rows.reduce((n, row) => n + row.delta, 0),
		changed.delta,
	);
	assert.equal(b.choices.size, 0);
});
import { initial, report, review } from "../apps/web/app/scenarios/review";
import { reconcile } from "../apps/web/app/scenarios/model";
test("filtering preserves global swing shares and exports the selected choices safely", () => {
	const { rows } = compare(
		exposure(positions).rows,
		preset("Minimum"),
		preset("Maximum"),
	);
	const names = (id: string) => (id === "launch" ? '=Launch, "X"' : "Cup");
	const result = review(rows, names, 40, {
		...initial,
		query: " LAUNCH ",
		side: "Extra NO",
		onlyFlagged: true,
	});
	assert.equal(result.flagged, 1);
	assert.equal(result.visible.length, 1);
	assert.equal(result.visible[0].weight, 60);
	const csv = report(result.visible, 40);
	assert.equal(csv.trim().split("\r\n").length, 2);
	assert.ok(csv.includes(`"'=Launch, ""X"""`));
	assert.ok(csv.includes("60.0000,40,Yes,0,300,150,YES,0,NO,300,300"));
	assert.equal(review(rows, names, 60, initial).flagged, 0);
});
test("custom selections survive quantity changes and disappear when sold or settled", () => {
	const a = pick(pick(preset("All void"), "cup", "NO"), "launch", "YES");
	const b = reconcile(a, new Set(["cup"]));
	assert.equal(b.choices.size, 1);
	const { rows } = compare(exposure(positions).rows, a, b);
	assert.equal(rows[0].second, "VOID");
	assert.equal(rows[1].second, "NO");
	assert.equal(reconcile(b, new Set()).choices.size, 0);
});
