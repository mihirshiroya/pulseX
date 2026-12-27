import type { Snap } from "../../../packages/contracts/live";

export function prices(book: Snap["book"]) {
	const bid = Math.max(0, ...book.filter((r) => r.bid).map((r) => r.price));
	const ask = Math.min(100, ...book.filter((r) => !r.bid).map((r) => r.price));
	return bid && ask !== 100
		? { spread: ask - bid, mid: (ask + bid) / 2 }
		: undefined;
}
export function contractPrice(yesPrice: number, outcome: string) {
	return outcome === "YES" ? yesPrice : 100 - yesPrice;
}
// Match the engine's YES book from the opposite side, best price first.
// Public levels include the trader's own orders, so this is indicative only.
export function estimate(
	book: Snap["book"],
	action: string,
	outcome: string,
	limit: number,
	qty: number,
	tif: string,
) {
	const buy = action === "BUY";
	const bid = buy === (outcome === "YES");
	const levels = book
		.filter((r) => r.bid !== bid)
		.sort((a, b) => (bid ? a.price - b.price : b.price - a.price));
	let depth = 0,
		value = 0;
	for (const level of levels) {
		const price = contractPrice(level.price, outcome);
		if (buy ? price > limit : price < limit) break;
		const amount = Math.min(level.qty, qty - depth);
		depth += amount;
		value += price * amount;
		if (depth === qty) break;
	}
	const fill = tif === "FOK" && depth < qty ? 0 : depth;
	return { depth, fill, average: fill ? value / fill : null };
}
