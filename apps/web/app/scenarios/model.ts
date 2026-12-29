import type { WalletData } from "../trader";
export type Positions = WalletData["positions"];
export function exposure(positions: Positions) {
	const groups = new Map<
		string,
		{ id: string; YES: number; NO: number; reserved: number }
	>();
	for (const p of positions) {
		if (p.qty <= 0 || (p.outcome !== "YES" && p.outcome !== "NO")) continue;
		const row = groups.get(p.market) ?? {
			id: p.market,
			YES: 0,
			NO: 0,
			reserved: 0,
		};
		row[p.outcome] += p.qty;
		row.reserved += p.reserved ?? 0;
		groups.set(p.market, row);
	}
	const holdings = Array.from(groups.values(), (r) => {
		const pairs = Math.min(r.YES, r.NO);
		const net = r.YES - r.NO;
		return {
			...r,
			pairs,
			net,
			swing: Math.abs(net) * 100,
			payout: { YES: r.YES * 100, NO: r.NO * 100, VOID: (r.YES + r.NO) * 50 },
		};
	});
	const low = holdings.reduce((sum, h) => sum + h.pairs * 100, 0);
	const swing = holdings.reduce((sum, h) => sum + h.swing, 0);
	const rows = holdings
		.map((h) => ({ ...h, weight: swing ? (h.swing * 100) / swing : 0 }))
		.sort((a, b) => b.swing - a.swing || a.id.localeCompare(b.id));
	return { rows, low, high: low + swing, swing };
}
