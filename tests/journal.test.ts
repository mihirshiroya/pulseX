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
