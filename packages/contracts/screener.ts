import type { WindowKey } from "./insights";

export type ScanRow = {
	id: string;
	title: string;
	closes: string;
	volume: number;
	trades: number;
	open: number | null;
	last: number | null;
	high: number | null;
	low: number | null;
	trend: { slot: number; price: number }[];
};
export type Scan = { range: WindowKey; asOf: string; rows: ScanRow[] };

export const orders = [
	"Most shares",
	"Top gainers",
	"Top decliners",
	"Highest price",
	"Lowest price",
	"Nearest 50%",
	"Closing soon",
] as const;
export const directions = [
	"Any move",
	"Rising",
	"Falling",
	"Unchanged",
	"No trades",
] as const;
export const deadlines = [
	"Any deadline",
	"Within 24h",
	"Within 7d",
	"Within 30d",
] as const;
export type Criteria = {
	range: WindowKey;
	side: "YES" | "NO";
	query: string;
	order: (typeof orders)[number];
	direction: (typeof directions)[number];
	deadline: (typeof deadlines)[number];
	savedOnly: boolean;
	min: number;
	max: number;
	volume: number;
};
export const defaults: Criteria = {
	range: "24h",
	side: "YES",
	query: "",
	order: orders[0],
	direction: directions[0],
	deadline: deadlines[0],
	savedOnly: false,
	min: 0,
	max: 100,
	volume: 0,
};
export type Shortlist = Pick<Criteria, "range" | "side"> & { ids: string[] };
