import { cell, downloadCsv } from "./csv";
export type Entry = { tx: string; reason: string; amount: string; at: string };
export function reasonLabel(reason: string) {
	return reason === "signup" ? "Starting credits" : reason;
}
export function report(ledger: Entry[], search: string, direction: string) {
	const term = search.trim().toLowerCase();
	const entries = ledger.filter(
		(l) =>
			(direction === "All" ||
				(direction === "Credits" ? +l.amount > 0 : +l.amount < 0)) &&
			[l.tx, l.reason, reasonLabel(l.reason)].some((value) =>
				value.toLowerCase().includes(term),
			),
	);
	let credits = 0,
		debits = 0;
	for (const entry of entries) {
		const n = Number(entry.amount);
		if (n > 0) credits += n;
		else debits -= n;
	}
	return { entries, credits, debits, net: credits - debits };
}
export function csv(entries: Entry[]) {
	return (
		[
			"Timestamp UTC,Transaction,Reason,Credits",
			...entries.map((l) =>
				[
					cell(new Date(l.at).toISOString()),
					cell(l.tx),
					cell(l.reason),
					String(Number(l.amount)),
				].join(","),
			),
		].join("\r\n") + "\r\n"
	);
}
export function download(entries: Entry[]) {
	downloadCsv("pulsex-wallet.csv", csv(entries));
}
