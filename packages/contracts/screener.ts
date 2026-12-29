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
