import { Target, ChartNoAxesColumn } from "lucide-react";
import { summarizeForecasts } from "./scores";
import type { JournalRow } from "./journal-data";

const scoreFormat = new Intl.NumberFormat("en-US", {
	minimumFractionDigits: 4,
	maximumFractionDigits: 4,
});
export function Scorecard({ rows }: { rows: JournalRow[] }) {
	const score = summarizeForecasts(rows);
	return (
		<aside className="scorecard">
			<article className="journalScore">
				<h3>
					<Target size={19} />
					Forecast accuracy
				</h3>
				{score.mean === null ? (
					<p>
						No scored forecasts in this view. Only YES and NO results count.
					</p>
				) : (
					<>
						<div className="scoreSummary">
							<strong>{scoreFormat.format(score.mean)}</strong>
							<span>
								Mean Brier score
								<br />
								{score.count} of {rows.length} scored
							</span>
						</div>
						<small>Lower is better · 0 is perfect</small>
						{score.matched !== null && score.benchmark !== null ? (
							<div className="comparison">
								<div>
									<span>You</span>
									<b>{scoreFormat.format(score.matched)}</b>
								</div>
								<div>
									<span>Last trade</span>
									<b>{scoreFormat.format(score.benchmark)}</b>
								</div>
								<small>
									Compared on {score.quoted}{" "}
									{score.quoted === 1 ? "market" : "markets"} with a trade at
									save time.
								</small>
							</div>
						) : (
							<p>No trade prices to compare for the scored forecasts.</p>
						)}
					</>
				)}
				<details>
					<summary>How scoring works</summary>
					<p>
						Only the last revision of each visible YES or NO market counts.
						Square the difference between your YES probability from 0 to 1 and
						the outcome (YES = 1, NO = 0). A 70% forecast scores 0.09 for YES or
						0.49 for NO. The comparison uses only markets with a recorded trade.
						Waiting and void markets are excluded.
					</p>
				</details>
			</article>
			{score.count > 0 && (
				<article className="calibration">
					<h3>
						<ChartNoAxesColumn size={19} />
						Calibration
					</h3>
					<p>Does your average forecast match how often YES won?</p>
					<div className="bandLabels">
						<span>Forecast</span>
						<span>Actual YES</span>
					</div>
					{score.bands.map((b) => (
						<div className="band" key={b.start}>
							<div className="between">
								<b>
									{b.start}–{b.end}%
								</b>
								<small>
									{b.yes} YES out of {b.count}
								</small>
							</div>
							{(
								[
									["Forecast", b.forecast],
									["Actual YES", b.rate],
								] as const
							).map(([name, percent]) => (
								<div
									className="bar"
									key={name}
									role="img"
									aria-label={name + " " + percent.toFixed(1) + "%"}
								>
									<div>
										<i style={{ width: percent + "%" }} />
									</div>
									<span>{percent.toFixed(1)}%</span>
								</div>
							))}
						</div>
					))}
					<small>
						Only populated bands are shown. Small samples can fluctuate.
					</small>
				</article>
			)}
		</aside>
	);
}
