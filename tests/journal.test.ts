import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type JournalRow,
	stage,
	selectRows,
	journalCsv,
} from "../apps/web/app/journal-data";
const time = Date.UTC(2030, 0, 1);
const entry: JournalRow = {
	market: "cup",
	title: "Who wins?",
	outcome: null,
	status: "active",
	revision: 1,
	note: "Early signs",
	price: 60,
	probability: 75,
	recorded: new Date(time).toISOString(),
	closes: new Date(time + 1000).toISOString(),
	evidence: null,
};
test("journal labels deadlines, paused markets and voids; filters, sorts and exports the same entries", () => {
	assert.equal(stage(entry, time), "Open");
	assert.equal(stage(entry, time + 1000), "Waiting");
	assert.equal(stage({ ...entry, status: "paused" }, time), "Waiting");
	const voided = {
		...entry,
		market: "other",
		title: "=Title",
		outcome: "VOID" as const,
		note: ' +note,"test"',
		price: null,
		recorded: new Date(time + 100).toISOString(),
	};
	assert.equal(stage(voided, time), "Void");
	const list = [entry, voided];
	assert.equal(selectRows(list, "", "All", "recent", time)[0], voided);
	assert.equal(selectRows(list, "", "All", "gap", time)[0], entry);
	assert.equal(selectRows(list, "who", "Waiting", "deadline", time).length, 0);
	const filtered = selectRows(list, " NOTE ", "Void", "deadline", time);
	assert.deepEqual(filtered, [voided]);
	const csv = journalCsv(filtered, time);
	assert.ok(!csv.includes("Early signs"));
	assert.ok(csv.includes(`"'=Title"`));
	assert.ok(csv.includes(`75,,"' +note,""test"""`));
});

import { brier, summarizeForecasts } from "../apps/web/app/scores";
test("binary scores use final outcomes and paired comparisons exclude missing quotes on both sides", () => {
	const yes: JournalRow = {
		...entry,
		outcome: "YES",
		probability: 70,
		price: 60,
	};
	const no: JournalRow = {
		...entry,
		outcome: "NO",
		probability: 70,
		price: null,
	};
	assert.equal(brier(yes), 0.09);
	assert.equal(brier(no), 0.49);
	assert.equal(brier(entry), null);
	const result = summarizeForecasts([
		yes,
		no,
		entry,
		{ ...yes, outcome: "VOID" },
	]);
	assert.equal(result.count, 2);
	assert.equal(result.quoted, 1);
	assert.equal(result.mean, 0.29);
	assert.equal(result.matched, 0.09);
	assert.equal(result.benchmark, 0.16);
	assert.equal(result.bands.length, 1);
	assert.equal(result.bands[0].rate, 50);
	assert.equal(result.bands[0].forecast, 70);
	assert.equal(summarizeForecasts([no]).benchmark, null);
	assert.equal(summarizeForecasts([entry]).mean, null);
});
test("calibration includes both endpoints exactly once and preserves perfect zero scores", () => {
	const rows = [0, 19, 20, 40, 60, 79, 80, 100].map((probability) => ({
		...entry,
		probability,
		outcome: "NO" as const,
	}));
	const result = summarizeForecasts(rows);
	assert.deepEqual(
		result.bands.map((b) => b.count),
		[2, 1, 1, 2, 2],
	);
	assert.equal(result.bands[4].forecast, 90);
	assert.equal(summarizeForecasts([rows[0]]).mean, 0);
	assert.equal(brier(rows[7]), 1);
});
