import { Download } from "lucide-react";
import { initial } from "./review";
export function Filters({
	filters,
	update,
	threshold,
	change,
	flagged,
	total,
	shown,
	download,
}: {
	filters: typeof initial;
	update: (v: typeof initial) => void;
	threshold: number;
	change: (n: number) => void;
	flagged: number;
	total: number;
	shown: number;
	download: () => void;
}) {
	return (
		<div className="scenarioFilters">
			<div className="limitLine">
				<label>
					Flag swing share above
					<select
						aria-label="Concentration threshold"
						value={threshold}
						onChange={(e) => change(+e.target.value)}
					>
						{[10, 20, 25, 33, 40, 50, 60, 75, 90].map((n) => (
							<option key={n} value={n}>
								{n}%
							</option>
						))}
					</select>
				</label>
				<button
					type="button"
					aria-pressed={filters.onlyFlagged}
					onClick={() =>
						update({ ...filters, onlyFlagged: !filters.onlyFlagged })
					}
				>
					Flagged only ({flagged})
				</button>
			</div>
			<div className="reviewTools">
				<input
					type="search"
					aria-label="Search holdings"
					placeholder="Search holdings"
					value={filters.query}
					onChange={(e) => update({ ...filters, query: e.target.value })}
				/>
				<select
					aria-label="Filter direction"
					value={filters.side}
					onChange={(e) => update({ ...filters, side: e.target.value })}
				>
					{["All holdings", "Extra YES", "Extra NO", "Balanced"].map((k) => (
						<option key={k}>{k}</option>
					))}
				</select>
				<select
					aria-label="Sort holdings"
					value={filters.order}
					onChange={(e) => update({ ...filters, order: e.target.value })}
				>
					{["Largest swing", "Largest difference", "Title"].map((k) => (
						<option key={k}>{k}</option>
					))}
				</select>
				<button type="button" disabled={!shown} onClick={download}>
					<Download size={15} />
					Export CSV ({shown})
				</button>
			</div>
			<div className="between">
				<small role="status">
					Showing {shown} of {total} markets. Totals include all holdings.
				</small>
				<button type="button" onClick={() => update(initial)}>
					Clear filters
				</button>
			</div>
			{!shown && <p>No holdings match these filters.</p>}
		</div>
	);
}
