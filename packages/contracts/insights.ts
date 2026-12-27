export const windows = {
	"1h": { seconds: 60, count: 60 },
	"24h": { seconds: 900, count: 96 },
	"7d": { seconds: 3600, count: 168 },
} as const;
export type WindowKey = keyof typeof windows;
export type Candle = {
	slot: number;
	open: number;
	high: number;
	low: number;
	close: number;
	volume: number;
	trades: number;
	value: number;
};
export type Series = { id: string; title: string; bars: Candle[] };
export type Snapshot = {
	end: string;
	asOf: string;
	anchored: boolean;
	seconds: number;
	count: number;
	series: Series[];
};
