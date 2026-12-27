import { bitcoinQuote } from "../apps/worker/price";
import test from "node:test";
import assert from "node:assert/strict";
test("reference feed is bounded, validates currency and skips unavailable quotes", async () => {
	for (const [amount, expected] of [
		[100, 50],
		[101, 55],
		[50, 20],
		[200, 80],
		[0, null],
	]) {
		assert.equal(
			await bitcoinQuote(100, async () =>
				Response.json({ data: { base: "BTC", currency: "USD", amount } }),
			),
			expected,
		);
	}
	assert.equal(
		await bitcoinQuote(100, async () =>
			Response.json({ data: { base: "BTC", currency: "EUR", amount: 120 } }),
		),
		null,
	);
	assert.equal(
		await bitcoinQuote(100, async () => {
			throw Error("offline");
		}),
		null,
	);
	await assert.rejects(bitcoinQuote(0));
});
