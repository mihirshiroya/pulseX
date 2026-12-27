import test from "node:test";
import assert from "node:assert/strict";
import { prices, estimate } from "../apps/web/app/quote";
const levels = [
	{ price: 55, bid: false, qty: 3 },
	{ price: 47, bid: true, qty: 2 },
	{ price: 50, bid: false, qty: 2 },
	{ price: 40, bid: true, qty: 4 },
];
test("two-sided spread and midpoint require both quotes", () => {
	assert.equal(prices([]), undefined);
	assert.equal(prices(levels.slice(0, 1)), undefined);
	assert.deepEqual(prices(levels), { spread: 3, mid: 48.5 });
});
test("best-first weighted quotes convert YES levels for both sides of NO", () => {
	assert.deepEqual(estimate(levels, "BUY", "YES", 55, 4, "GTC"), {
		depth: 4,
		fill: 4,
		average: 52.5,
	});
	assert.equal(estimate(levels, "SELL", "NO", 45, 4, "IOC").average, 47.5);
	assert.equal(estimate(levels, "BUY", "NO", 60, 4, "GTC").average, 56.5);
	assert.equal(estimate(levels, "SELL", "YES", 40, 4, "GTC").average, 43.5);
	assert.deepEqual(estimate(levels, "BUY", "NO", 59, 4, "FOK"), {
		depth: 2,
		fill: 0,
		average: null,
	});
	assert.equal(estimate(levels, "BUY", "YES", 49, 1, "IOC").fill, 0);
});
