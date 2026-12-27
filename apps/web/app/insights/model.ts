import type {
	Candle,
	Snapshot,
	Series,
} from "../../../../packages/contracts/insights";

export type Outcome = "YES" | "NO";
export function priceSide(bar: Candle, side: Outcome): Candle {
	if (side === "YES") return bar;
	return {
		...bar,
		open: 100 - bar.open,
		high: 100 - bar.low,
		low: 100 - bar.high,
		close: 100 - bar.close,
		value: 100 * bar.volume - bar.value,
	};
}
export function summarize(bars: Candle[]) {
	if (!bars.length) return null;
	const volume = bars.reduce((s, b) => s + b.volume, 0);
	const close = bars[bars.length - 1].close;
	return {
		close,
		change: close - bars[0].open,
		high: Math.max(...bars.map((b) => b.high)),
		low: Math.min(...bars.map((b) => b.low)),
		trades: bars.reduce((s, b) => s + b.trades, 0),
		volume,
		vwap: bars.reduce((s, b) => s + b.value, 0) / volume,
	};
}
export function intervalEnd(snapshot: Snapshot, slot: number) {
	return new Date(
		Date.parse(snapshot.end) -
			(snapshot.count - 1 - slot) * snapshot.seconds * 1000,
	);
}
export function stamp(snapshot: Snapshot, slot: number) {
	return intervalEnd(snapshot, slot)
		.toISOString()
		.slice(0, 19)
		.replace("T", " ");
}
export function project(
	snapshot: Snapshot,
	side: Outcome,
	through: number,
): Series[] {
	return snapshot.series.map((s) => ({
		...s,
		bars: s.bars
			.filter((b) => b.slot <= through)
			.map((b) => priceSide(b, side)),
	}));
}
