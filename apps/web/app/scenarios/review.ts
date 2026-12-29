import { cell } from "../csv";
import type { compare } from "./model";
type Rows = ReturnType<typeof compare>["rows"];
export const initial = {
	query: "",
	side: "All holdings",
	order: "Largest swing",
	onlyFlagged: false,
};
export function review(
	rows: Rows,
	titleFor: (id: string) => string,
	threshold: number,
	filters: typeof initial,
) {
	const query = filters.query.trim().toLowerCase();
	const all = rows.map((r) => ({
		...r,
		title: titleFor(r.id),
		flagged: r.weight > threshold,
	}));
	const visible = all.filter((r) => {
		if (filters.onlyFlagged && !r.flagged) return false;
		if (!r.title.toLowerCase().includes(query)) return false;
		switch (filters.side) {
			case "Extra YES":
				return r.net > 0;
			case "Extra NO":
				return r.net < 0;
			case "Balanced":
				return r.net === 0;
			default:
				return true;
		}
	});
	if (filters.order === "Title")
		visible.sort((a, b) => a.title.localeCompare(b.title));
	if (filters.order === "Largest difference")
		visible.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
	return { visible, flagged: all.filter((r) => r.flagged).length };
}
export function report(
	rows: ReturnType<typeof review>["visible"],
	threshold: number,
) {
	const lines = [
		"Market ID,Question,YES shares,NO shares,Reserved,Pairs,Net YES shares,Swing cr,Weight percent,Threshold percent,Above threshold,YES cr,NO cr,VOID cr,Case A,A cr,Case B,B cr,B minus A cr",
	];
	for (const r of rows)
		lines.push(
			[
				cell(r.id),
				cell(r.title),
				r.YES,
				r.NO,
				r.reserved,
				r.pairs,
				r.net,
				r.swing,
				r.weight.toFixed(4),
				threshold,
				r.flagged ? "Yes" : "No",
				r.payout.YES,
				r.payout.NO,
				r.payout.VOID,
				r.first,
				r.valueA,
				r.second,
				r.valueB,
				r.delta,
			].join(","),
		);
	return lines.join("\r\n") + "\r\n";
}
