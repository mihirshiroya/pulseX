import type {
	Criteria,
	Scan,
	ScanRow,
} from "../../../../packages/contracts/screener";
export function movement(r: ScanRow) {
	return (r.last ?? 0) - (r.open ?? 0);
}
const invert = (price: number | null) => (price === null ? null : 100 - price);
export function quote(r: ScanRow, side: Criteria["side"]): ScanRow {
	if (side === "YES") return r;
	return {
		...r,
		open: invert(r.open),
		last: invert(r.last),
		high: invert(r.low),
		low: invert(r.high),
		trend: r.trend.map((p) => ({ ...p, price: 100 - p.price })),
	};
}
export function screen(scan: Scan, c: Criteria, saved: string[]) {
	const q = c.query.trim().toLowerCase();
	const days = {
		"Any deadline": Infinity,
		"Within 24h": 1,
		"Within 7d": 7,
		"Within 30d": 30,
	}[c.deadline];
	const end = Date.parse(scan.asOf) + days * 86400000;
	const rows = scan.rows.map((r) => quote(r, c.side));
	const visible = rows.filter((r) => {
		if (
			!r.title.toLowerCase().includes(q) ||
			(c.savedOnly && !saved.includes(r.id)) ||
			r.volume < c.volume ||
			Date.parse(r.closes) > end
		)
			return false;
		if (r.last === null)
			return (
				c.min === 0 &&
				c.max === 100 &&
				(c.direction === "No trades" || c.direction === "Any move")
			);
		if (r.last < c.min || r.last > c.max) return false;
		switch (c.direction) {
			case "No trades":
				return false;
			case "Rising":
				return movement(r) > 0;
			case "Falling":
				return movement(r) < 0;
			case "Unchanged":
				return movement(r) === 0;
			default:
				return true;
		}
	});
	visible.sort((a, b) => {
		if (c.order === "Closing soon")
			return Date.parse(a.closes) - Date.parse(b.closes);
		if (c.order === "Most shares") return b.volume - a.volume;
		if (a.last === null || b.last === null)
			return Number(a.last === null) - Number(b.last === null);
		switch (c.order) {
			case "Top gainers":
				return movement(b) - movement(a);
			case "Top decliners":
				return movement(a) - movement(b);
			case "Highest price":
				return b.last - a.last;
			case "Lowest price":
				return a.last - b.last;
			default:
				return Math.abs(a.last - 50) - Math.abs(b.last - 50);
		}
	});
	return { rows, visible };
}
