import { cell } from "../csv";
import type {
	ScanRow,
	Criteria,
} from "../../../../packages/contracts/screener";
import { movement } from "./model";

export function resultsCSV(rows: ScanRow[], asOf: string, c: Criteria) {
	const lines = [
		"Market ID,Question,Closes UTC,Snapshot UTC,Window,Outcome,First,Last,Change pp,Low,High,Shares,Trades",
	];
	for (const r of rows)
		lines.push(
			[
				cell(r.id),
				cell(r.title),
				r.closes,
				asOf,
				c.range,
				c.side,
				r.open,
				r.last,
				r.last === null ? null : movement(r),
				r.low,
				r.high,
				r.volume,
				r.trades,
			].join(","),
		);
	return lines.join("\r\n") + "\r\n";
}

const stamp = (d: Date) =>
	d
		.toISOString()
		.replace(/[-:]/g, "")
		.replace(/\.\d{3}Z$/, "Z");
function escapeText(text: string) {
	return text
		.replace(/\\/g, "\\\\")
		.replace(/\r\n|\r|\n/g, "\\n")
		.replace(/[,;]/g, "\\$&");
}
// iCalendar counts bytes, including the space on a continuation line.
function fold(line: string) {
	let result = "",
		size = 0;
	const encoder = new TextEncoder();
	for (const point of line) {
		const n = encoder.encode(point).length;
		if (size + n > 75) {
			result += "\r\n ";
			size = 1;
		}
		result += point;
		size += n;
	}
	return result;
}
export function deadlinesICS(rows: ScanRow[], now: Date, minutes: number) {
	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//PulseX//Simulated market deadlines//EN",
		"CALSCALE:GREGORIAN",
	];
	let events = 0,
		alarms = 0;
	for (const r of rows) {
		const close = new Date(r.closes);
		close.setUTCMilliseconds(0);
		const remaining = close.getTime() - now.getTime();
		if (!(remaining > 0)) continue;
		events++;
		const summary = escapeText("PulseX closes · " + r.title);
		lines.push(
			"BEGIN:VEVENT",
			"UID:market-" + encodeURIComponent(r.id) + "@pulsex.invalid",
			"DTSTAMP:" + stamp(now),
			"DTSTART:" + stamp(close),
			"SUMMARY:" + summary,
			"TRANSP:TRANSPARENT",
		);
		if (minutes > 0 && remaining > minutes * 60000) {
			alarms++;
			lines.push(
				"BEGIN:VALARM",
				"ACTION:DISPLAY",
				"DESCRIPTION:" + summary,
				"TRIGGER:-PT" + minutes + "M",
				"END:VALARM",
			);
		}
		lines.push("END:VEVENT");
	}
	lines.push("END:VCALENDAR");
	return { events, alarms, file: lines.map(fold).join("\r\n") + "\r\n" };
}
