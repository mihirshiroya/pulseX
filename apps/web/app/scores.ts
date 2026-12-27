import type { JournalRow } from "./journal-data";

// Binary Brier loss in integer basis points, rounded only for display.
function loss(percent: number, yes: boolean) {
	return (percent - (yes ? 100 : 0)) ** 2;
}
export function brier(row: JournalRow) {
	if (row.outcome !== "YES" && row.outcome !== "NO") return null;
	return loss(row.probability, row.outcome === "YES") / 10000;
}
export function summarizeForecasts(rows: JournalRow[]) {
	let total = 0,
		matched = 0,
		market = 0,
		count = 0,
		quoted = 0;
	const buckets = Array.from({ length: 5 }, (_, i) => ({
		start: i * 20,
		end: i === 4 ? 100 : i * 20 + 19,
		count: 0,
		probability: 0,
		yes: 0,
	}));
	for (const row of rows) {
		if (row.outcome !== "YES" && row.outcome !== "NO") continue;
		const yes = row.outcome === "YES";
		const value = loss(row.probability, yes);
		count++;
		total += value;
		if (row.price !== null) {
			quoted++;
			matched += value;
			market += loss(row.price, yes);
		}
		const band = buckets[Math.min(4, Math.floor(row.probability / 20))];
		band.count++;
		band.probability += row.probability;
		if (yes) band.yes++;
	}
	return {
		count,
		quoted,
		mean: count ? total / (10000 * count) : null,
		matched: quoted ? matched / (10000 * quoted) : null,
		benchmark: quoted ? market / (10000 * quoted) : null,
		bands: buckets
			.filter((b) => b.count > 0)
			.map((b) => ({
				...b,
				forecast: b.probability / b.count,
				rate: (b.yes * 100) / b.count,
			})),
	};
}
