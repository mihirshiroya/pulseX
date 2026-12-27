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
function cell(text: string) {
	const value = String(text);
	const prefix = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" : "";
	return '"' + prefix + value.replaceAll('"', '""') + '"';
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
	const link = document.createElement("a");
	link.download = "pulsex-wallet.csv";
	link.href = URL.createObjectURL(
		new Blob([csv(entries)], { type: "text/csv;charset=utf-8" }),
	);
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
