import test from "node:test";
import assert from "node:assert/strict";
import { csv, report } from "../apps/web/app/history";
const ledger = [
	{ tx: "tx1", reason: "signup", amount: "10000", at: "2026-01-01T00:00:00Z" },
	{
		tx: "tx2",
		reason: '=A1,"test"',
		amount: "-20",
		at: "2026-01-02T00:00:00Z",
	},
];
test("wallet totals follow direction and case-insensitive transaction or reason filters", () => {
	assert.equal(report(ledger, "", "All").net, 9980);
	assert.equal(report(ledger, "TX2", "Credits").entries.length, 0);
	assert.equal(report(ledger, "starting", "All").credits, 10000);
	assert.equal(report(ledger, " TX2 ", "Debits").debits, 20);
});
test("CSV quotes text, neutralizes formula prefixes and preserves signed amounts", () => {
	assert.equal(
		csv(ledger.slice(1)),
		`Timestamp UTC,Transaction,Reason,Credits\r\n"2026-01-02T00:00:00.000Z","tx2","'=A1,""test""",-20\r\n`,
	);
});
