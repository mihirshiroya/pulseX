import type { Revision } from "./forecast";
import { brier } from "./scores";
import { cell } from "./csv";

export type JournalRow = Revision & {
	title: string;
	status: string;
	closes: string;
	outcome: "YES" | "NO" | "VOID" | null;
	evidence: string | null;
};
export const states = ["All", "Open", "Waiting", "Scored", "Void"] as const;
export function stage(row: JournalRow, now: number) {
	if (row.outcome === "VOID") return "Void";
	if (row.outcome === "YES" || row.outcome === "NO") return "Scored";
	return row.status === "active" && Date.parse(row.closes) > now
		? "Open"
		: "Waiting";
}
function gap(row: JournalRow) {
	return row.price === null ? -1 : Math.abs(row.price - row.probability);
}
export function selectRows(
	rows: JournalRow[],
	query: string,
	state: string,
	sort: string,
	now: number,
) {
	const term = query.trim().toLowerCase();
	const filtered = rows.filter(
		(row) =>
			(state === "All" || stage(row, now) === state) &&
			[row.title, row.note].some((text) => text.toLowerCase().includes(term)),
	);
	return filtered.sort((a, b) => {
		if (sort === "deadline") return Date.parse(a.closes) - Date.parse(b.closes);
		if (sort === "gap") return gap(b) - gap(a);
		return Date.parse(b.recorded) - Date.parse(a.recorded);
	});
}
export function journalCsv(rows: JournalRow[], now: number) {
	return (
		[
			"Market ID,Question,Stage,Close UTC,Recorded UTC,Revision,Forecast YES %,Last trade YES %,Note,Outcome,Evidence,Brier score",
			...rows.map((row) =>
				[
					cell(row.market),
					cell(row.title),
					stage(row, now),
					cell(new Date(row.closes).toISOString()),
					cell(new Date(row.recorded).toISOString()),
					row.revision,
					row.probability,
					row.price ?? "",
					cell(row.note),
					row.outcome ?? "",
					cell(row.evidence ?? ""),
					brier(row) ?? "",
				].join(","),
			),
		].join("\r\n") + "\r\n"
	);
}
