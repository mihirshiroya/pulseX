import { Scorecard } from "./scorecard";
import { brier } from "./scores";
import { useState, useEffect } from "react";
import { ArrowUpRight, BookOpen, Download, RefreshCw } from "lucide-react";
import { difference, type ForecastApi } from "./forecast";
import { downloadCsv } from "./csv";
import {
	type JournalRow,
	selectRows,
	stage,
	states,
	journalCsv,
} from "./journal-data";

type Props = {
	api: ForecastApi;
	token: string;
	openMarket: (id: string) => void;
	explore: () => void;
};

export function Journal({ api, token, openMarket, explore }: Props) {
	const [rows, setRows] = useState<JournalRow[]>();
	const [query, search] = useState("");
	const [scope, filter] = useState("All");
	const [sort, order] = useState("recent");
	const [version, refresh] = useState(0);
	const [error, fail] = useState(false);
	const [loading, start] = useState(true);
	const [updated, stamp] = useState(0);
	useEffect(() => {
		let active = true;
		let timer: ReturnType<typeof setTimeout>;
		async function load() {
			start(true);
			try {
				const data = (await api("/me/forecasts")) as JournalRow[];
				if (active) {
					setRows(data);
					stamp(Date.now());
					fail(false);
				}
			} catch {
				if (active) fail(true);
			} finally {
				if (active) {
					start(false);
					timer = setTimeout(load, 30000);
				}
			}
		}
		load();
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [version, token]);
	const visible = selectRows(rows ?? [], query, scope, sort, updated);
	return (
		<div className="journal">
			<div className="between journalHead">
				<div>
					<h2>My forecasts</h2>
					<p>
						Private · Latest revision per market
						{updated
							? " · Updated " + new Date(updated).toLocaleTimeString()
							: ""}
					</p>
				</div>
				<div className="journalButtons">
					<button
						type="button"
						aria-label="Refresh journal"
						disabled={loading}
						onClick={() => refresh(version + 1)}
					>
						<RefreshCw size={16} />
					</button>
					<button
						type="button"
						disabled={!visible.length}
						onClick={() =>
							downloadCsv("pulsex-forecasts.csv", journalCsv(visible, updated))
						}
					>
						<Download size={16} /> Export forecasts ({visible.length})
					</button>
				</div>
			</div>
			{error && (
				<p role="alert">
					Could not refresh your journal.{" "}
					{rows ? "Showing previously loaded data." : ""}
				</p>
			)}
			{!rows && loading && <p role="status">Loading forecasts…</p>}
			{rows &&
				(!rows.length ? (
					<article className="empty">
						<BookOpen />
						<h3>Start your journal</h3>
						<p>
							Open a market and choose My forecast to record a probability
							without placing an order.
						</p>
						<button type="button" className="primary" onClick={explore}>
							Explore markets
						</button>
					</article>
				) : (
					<>
						<div className="journalFilters">
							<input
								type="search"
								aria-label="Search forecasts"
								placeholder="Search questions or notes"
								value={query}
								onChange={(e) => search(e.target.value)}
							/>
							<select
								aria-label="Forecast stage"
								value={scope}
								onChange={(e) => filter(e.target.value)}
							>
								{states.map((s) => (
									<option key={s} value={s}>
										{s === "All" ? "All stages" : s}
									</option>
								))}
							</select>
							<select
								aria-label="Sort forecasts"
								value={sort}
								onChange={(e) => order(e.target.value)}
							>
								<option value="recent">Latest first</option>
								<option value="deadline">Earliest close</option>
								<option value="gap">Largest gap</option>
							</select>
						</div>
						{visible.length === 0 ? (
							<article className="empty">
								No matching forecasts
								<button
									type="button"
									onClick={() => {
										filter("All");
										search("");
										order("recent");
									}}
								>
									Clear filters
								</button>
							</article>
						) : (
							<div className="journalLayout">
								<article className="journalRows">
									<h3>
										<BookOpen size={18} />
										Forecasts ({visible.length})
									</h3>
									{visible.map((row) => {
										const score = brier(row);
										return (
											<section key={row.market} className="journalEntry">
												<div className="between">
													<small>
														{stage(row, updated)} ·{" "}
														{row.outcome ??
															"Close " + new Date(row.closes).toLocaleString()}
													</small>
													<small>
														{row.revision === 1
															? "1 revision"
															: row.revision + " revisions"}
													</small>
												</div>
												<button
													type="button"
													className="openPrediction"
													onClick={() => openMarket(row.market)}
												>
													{row.title}
													<ArrowUpRight size={16} />
												</button>
												<div className="predictionLine">
													<strong>{row.probability}% YES</strong>
													<small>
														{difference(row.probability, row.price)} at save
													</small>
													{score !== null && (
														<small className="scoreValue">
															Brier {score.toFixed(4)}
														</small>
													)}
												</div>
												{row.evidence && (
													<div className="evidence">
														<b>Evidence</b> · {row.evidence}
													</div>
												)}
												{row.note && <p className="journalNote">{row.note}</p>}
												<small>
													Saved {new Date(row.recorded).toLocaleString()}
												</small>
											</section>
										);
									})}
								</article>
								<Scorecard rows={visible} />
							</div>
						)}
					</>
				))}
		</div>
	);
}
