export type Tick = {
	at?: string;
	correlation?: string;
	seq: number;
	price: number;
	qty: number;
	kind: string;
};
export type Snap = {
	id: string;
	seq: number;
	trades: Tick[];
	book: { bid: boolean; qty: number; price: number }[];
};
export type Delta = Snap & { base?: number };
// Undefined means the client missed data and needs an authoritative snapshot.
export function advance(old: Snap, d: Delta): Snap | undefined {
	if (old.id === d.id && old.seq >= d.seq) return old;
	if (d.base === undefined) return d;
	if (old.id !== d.id || d.base > old.seq) return;
	return {
		id: d.id,
		seq: d.seq,
		book: d.book,
		trades: [...d.trades.filter((t) => t.seq > old.seq), ...old.trades].slice(
			0,
			150,
		),
	};
}
