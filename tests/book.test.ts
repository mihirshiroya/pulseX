import { Book, type Order } from "../apps/engine/book";
import * as fc from "fast-check";
import test from "node:test";
import assert from "node:assert/strict";
const base: Order = {
	id: "a",
	userId: "a",
	action: "BUY",
	outcome: "YES",
	price: 60,
	qty: 3,
	tif: "GTC",
};
test("priority, FOK, mint, self and cancel", () => {
	const b = new Book();
	b.place(base);
	assert.deepEqual(b.place(base), []);
	const no: Order = { ...base, outcome: "NO", price: 45 };
	assert.equal(b.place({ ...no, id: "x" })[0].type, "CANCELLED");
	b.place({ ...base, id: "b" });
	assert.equal(
		b.place({ ...no, id: "y", userId: "c", qty: 7, tif: "FOK" })[0].type,
		"CANCELLED",
	);
	const trades = b.place({ ...no, id: "z", userId: "c", qty: 4 });
	assert.deepEqual(
		trades.map((e) => [e.kind, e.maker, e.qty, e.yesPrice]),
		[
			["MINT", "a", 3, 60],
			["MINT", "b", 1, 60],
		],
	);
	assert.equal(b.cancel("b", "c").length, 0);
	assert.equal(b.cancel("b", "a")[0].qty, 2);
});
test("uncrossed, conserved and deterministic", () =>
	fc.assert(
		fc.property(
			fc.array(
				fc.record({
					price: fc.integer({ min: 1, max: 99 }),
					qty: fc.integer({ min: 1, max: 100 }),
					action: fc.constantFrom("BUY", "SELL"),
					outcome: fc.constantFrom("YES", "NO"),
					userId: fc.constantFrom("a", "b", "c"),
					tif: fc.constantFrom("GTC", "IOC", "FOK"),
				}),
				{ minLength: 20, maxLength: 100 },
			),
			(orders) => {
				const b = new Book(),
					replay = new Book();
				let total = 0;
				orders.forEach((o, i) => {
					const order = { ...o, id: String(i) } as Order;
					total += o.qty;
					const events = b.place(order);
					assert.deepEqual(events, replay.place(order));
					for (const e of events)
						if (e.type !== "RESTED")
							total -= Number(e.qty) * (e.type === "TRADE" ? 2 : 1);
					assert.equal(
						total,
						b.orders.reduce((s, r) => s + r.left, 0),
					);
					assert.ok(
						Math.max(0, ...b.orders.filter((r) => r.bid).map((r) => r.level)) <
							Math.min(
								100,
								...b.orders.filter((r) => !r.bid).map((r) => r.level),
							),
					);
				});
			},
		),
	));
