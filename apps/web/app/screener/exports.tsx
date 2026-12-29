import { CalendarDays, Download } from "lucide-react";
import { useState } from "react";
import type {
	ScanRow,
	Criteria,
} from "../../../../packages/contracts/screener";
import { downloadCsv, downloadFile } from "../csv";
import { deadlinesICS, resultsCSV } from "./export";

export function Exports({
	rows,
	criteria,
	asOf,
}: {
	rows: ScanRow[];
	criteria: Criteria;
	asOf: string;
}) {
	const [minutes, setMinutes] = useState(0);
	const [status, notify] = useState("");
	function calendar() {
		const { events, alarms, file } = deadlinesICS(rows, new Date(), minutes);
		if (!events) {
			notify(
				"These closing times have passed. Refresh to check current markets.",
			);
			return;
		}
		downloadFile("pulsex-deadlines.ics", file, "text/calendar");
		notify(
			`Calendar file includes ${events} deadlines and ${alarms} reminders. Import it in your calendar. Elapsed times are skipped.`,
		);
	}
	return (
		<>
			<div className="scanExports">
				<button
					disabled={!rows.length}
					type="button"
					onClick={() => {
						notify("");
						downloadCsv("pulsex-markets.csv", resultsCSV(rows, asOf, criteria));
					}}
				>
					<Download size={15} />
					Export CSV
				</button>
				<label>
					Reminder
					<select
						value={minutes}
						onChange={(e) => {
							setMinutes(+e.target.value);
							notify("");
						}}
					>
						<option value={0}>None</option>
						<option value={15}>15 min before</option>
						<option value={60}>1 hour before</option>
						<option value={1440}>1 day before</option>
					</select>
				</label>
				<button type="button" disabled={!rows.length} onClick={calendar}>
					<CalendarDays size={15} />
					Calendar (.ics)
				</button>
			</div>
			{status && (
				<small className="scanMessage" role="status">
					{status}
				</small>
			)}
		</>
	);
}
