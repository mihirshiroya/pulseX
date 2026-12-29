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

export type Holding = ReturnType<typeof exposure>["rows"][number];
export type Outcome = keyof Holding["payout"];
export type Preset = "Minimum" | "Maximum" | "All void";
export type Scenario = {
	preset: Preset;
	choices: ReadonlyMap<string, Outcome>;
};
export const preset = (name: Preset): Scenario => ({
	preset: name,
	choices: new Map(),
});
export function pick(s: Scenario, id: string, value: Outcome): Scenario {
	return { ...s, choices: new Map(s.choices).set(id, value) };
}
function outcome(h: Holding, s: Scenario): Outcome {
	const selection = s.choices.get(h.id);
	if (selection) return selection;
	if (s.preset === "All void" || !h.net) return "VOID";
	return (s.preset === "Maximum") === h.net > 0 ? "YES" : "NO";
}
export function compare(holdings: Holding[], a: Scenario, b: Scenario) {
	const rows = holdings.map((h) => {
		const first = outcome(h, a),
			second = outcome(h, b);
		const valueA = h.payout[first],
			valueB = h.payout[second];
		return { ...h, first, second, valueA, valueB, delta: valueB - valueA };
	});
	const totalA = rows.reduce((n, r) => n + r.valueA, 0);
	const totalB = rows.reduce((n, r) => n + r.valueB, 0);
	return { rows, totalA, totalB, delta: totalB - totalA };
}

export function reconcile(s: Scenario, active: Set<string>) {
	if ([...s.choices.keys()].every((key) => active.has(key))) return s;
	return {
		...s,
		choices: new Map([...s.choices].filter(([key]) => active.has(key))),
	};
}
