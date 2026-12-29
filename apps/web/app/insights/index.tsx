import { useEffect, useState } from "react";
import { RefreshCw, ArrowUpRight, ScanLine, Play } from "lucide-react";
import {
	windows,
	type WindowKey,
	type Snapshot,
	type Series,
} from "../../../../packages/contracts/insights";
import type { Market } from "../admin";
import { project, stamp, summarize, seriesCsv, type Outcome } from "./model";
import { downloadCsv } from "../csv";
import { ComparePicker, Comparison } from "./compare";
import { Replay } from "./replay";
import { Plot } from "./plot";

import type { Shortlist } from "../../../../packages/contracts/screener";
type Props = {
	shortlist?: Shortlist;
	markets: Market[];
	initial: string;
	openMarket: (id: string) => void;
};
export function Insights({ markets, initial, openMarket, shortlist }: Props) {
	// Market discovery polls independently. Keep the replay selection tied to
	// its original snapshot, even if discovery changes while it is playing.
	const [locked, lock] = useState<Market[] | null>(null);
	const options = locked ?? markets.filter((m) => m.status !== "draft");
	const [selection, select] = useState(shortlist?.ids ?? [initial]);
	const [primary, ...rest] = selection;
	const id = options.find((m) => m.id === primary)?.id ?? options[0]?.id;
	const ids = [
		id,
		...rest.filter((v) => v !== id && options.some((m) => m.id === v)),
	];
	function choose(target: string) {
		select(ids.map((v) => (v === id ? target : v === target ? id : v)));
	}
	const [range, period] = useState<WindowKey>(shortlist?.range ?? "1h");
	const [anchor, align] = useState(shortlist ? "now" : "latest");
	const [side, pick] = useState<Outcome>(shortlist?.side ?? "YES");

	const [version, refresh] = useState(0);
	const [result, setResult] = useState<{ key: string; data?: Snapshot }>();
	const params = new URLSearchParams({ range, anchor });
	for (const market of ids.slice(1)) params.append("compare", market);
	const path = "/markets/" + encodeURIComponent(id) + "/insights?" + params;
	const key = path + "#" + version;
	useEffect(() => {
		if (!id) return;
		const request = new AbortController();
		fetch(path, { signal: request.signal })
			.then(async (res) => {
				if (!res.ok) throw Error();
				const data = await res.json();
				if (!request.signal.aborted) setResult({ key, data });
			})
			.catch(() => {
				if (!request.signal.aborted) setResult({ key });
			});
		return () => request.abort();
	}, [id, path, key]);
	if (!id)
		return <article className="empty">No published market available</article>;
	const data = result?.key === key ? result.data : undefined;
	return (
		<div className="insights">
			<fieldset disabled={!!locked} className="studyScope">
				<div className="studyControls">
					<select
						aria-label="Primary market"
						value={id}
						onChange={(e) => choose(e.target.value)}
					>
						{options.map((m) => (
							<option key={m.id} value={m.id}>
								{m.title}
							</option>
						))}
					</select>
					<div className="seg">
						{(Object.keys(windows) as WindowKey[]).map((w) => (
							<button
								type="button"
								key={w}
								aria-pressed={range === w}
								onClick={() => period(w)}
							>
								{w}
							</button>
						))}
					</div>
					<select
						aria-label="Window end"
						value={anchor}
						onChange={(e) => align(e.target.value)}
					>
						<option value="latest">At latest trade</option>
						<option value="now">Ending now</option>
					</select>
					<button
						type="button"
						aria-label="Refresh insights"
						onClick={() => refresh(version + 1)}
					>
						<RefreshCw size={16} />
					</button>
				</div>
				<ComparePicker select={select} markets={options} ids={ids} />
			</fieldset>
			{data ? (
				<Study
					key={key}
					replaying={!!locked}
					start={() => lock(options.filter((m) => ids.includes(m.id)))}
					exit={() => {
						lock(null);
						refresh((v) => v + 1);
					}}
					choose={choose}
					snapshot={data}
					side={side}
					pick={pick}
					openMarket={openMarket}
				/>
			) : result?.key === key ? (
				<article className="empty" role="alert">
					Could not load market history.
					<button type="button" onClick={() => refresh(version + 1)}>
						Retry
					</button>
				</article>
			) : (
				<p role="status">Loading market history…</p>
			)}
		</div>
	);
}

function Metrics({ series }: { series: Series }) {
	const stats = summarize(series.bars);
	return (
		<dl className="studyStats">
			<div>
				<dt>Change</dt>
				<dd
					className={
						stats && stats.change !== 0 ? (stats.change > 0 ? "yes" : "no") : ""
					}
				>
					{stats ? (stats.change > 0 ? "+" : "") + stats.change + " pp" : "—"}
				</dd>
			</div>
			<div>
				<dt>High / low</dt>
				<dd>{stats ? stats.high + " / " + stats.low + "%" : "—"}</dd>
			</div>
			<div>
				<dt title="Volume-weighted average price">VWAP</dt>
				<dd>{stats ? stats.vwap.toFixed(2) + " cr" : "—"}</dd>
			</div>
			<div>
				<dt>Shares</dt>
				<dd>{(stats?.volume ?? 0).toLocaleString("en-US")}</dd>
			</div>
			<div>
				<dt>Trades</dt>
				<dd>{(stats?.trades ?? 0).toLocaleString("en-US")}</dd>
			</div>
		</dl>
	);
}
function Study({
	replaying,
	start,
	exit,
	choose,
	snapshot,
	side,
	pick,
	openMarket,
}: {
	replaying: boolean;
	start: () => void;
	exit: () => void;
	choose: (id: string) => void;
	snapshot: Snapshot;
	side: Outcome;
	pick: (s: Outcome) => void;
	openMarket: Props["openMarket"];
}) {
	const [selected, inspect] = useState(
		snapshot.series[0].bars.at(-1)?.slot ?? snapshot.count - 1,
	);
	const [position, seek] = useState(0);
	const slot = replaying ? position : selected;
	const through = replaying ? position : snapshot.count - 1;
	const series = project(snapshot, side, through);
	const primary = series[0];
	const close = primary.bars.at(-1)?.close;
	const bar = primary.bars.find((b) => b.slot === slot);
	return (
		<div className="studyLayout">
			{replaying && <Replay {...{ snapshot, position, seek, exit }} />}
			<article className="studyChart">
				<div className="between">
					<h2>{primary.title}</h2>
					{!replaying && (
						<button
							type="button"
							className="beginReplay"
							disabled={!series.some((s) => s.bars.length)}
							onClick={start}
						>
							<Play size={15} /> Start replay
						</button>
					)}
				</div>
				<p>
					{snapshot.seconds / 60} min intervals ·{" "}
					{replaying
						? "Revealed through"
						: snapshot.anchored
							? "Latest trade"
							: "Snapshot"}{" "}
					{stamp(snapshot, through)} UTC
				</p>
				<div className="between">
					<div className="quote">
						{close === undefined ? "—" : close + "%"}
						<span>{side} close</span>
					</div>
					<div className="seg">
						{(["YES", "NO"] as const).map((s) => (
							<button
								type="button"
								key={s}
								aria-pressed={s === side}
								onClick={() => pick(s)}
							>
								{s}
							</button>
						))}
					</div>
				</div>
				<Metrics series={primary} />
				<Plot
					snapshot={snapshot}
					series={series}
					slot={slot}
					inspect={inspect}
					frozen={replaying}
				/>
				<small>
					{series.length === 1
						? "Green closes at or above the open. Pink closes below."
						: "Lines show closing prices. Volume is for the primary market."}{" "}
					{replaying
						? "The shaded interval marks the replay position."
						: "Gaps have no trades."}
				</small>
			</article>
			<aside className="studyAside">
				<article className="inspector">
					<h3>
						<ScanLine size={19} />
						Interval details
					</h3>
					<p>Ending {stamp(snapshot, slot)} UTC</p>
					{bar ? (
						<dl>
							{Object.entries({
								Open: bar.open + "%",
								High: bar.high + "%",
								Low: bar.low + "%",
								Close: bar.close + "%",
								Shares: bar.volume,
								Trades: bar.trades,
								VWAP: (bar.value / bar.volume).toFixed(2) + " cr",
							}).map(([label, value]) => (
								<div className="row" key={label}>
									<dt>{label}</dt>
									<dd>{value}</dd>
								</div>
							))}
						</dl>
					) : (
						<p>No trades in this interval.</p>
					)}
					<small>
						{replaying
							? "Use the replay slider to inspect a different interval. "
							: "Move across the chart or use the arrow keys. "}
						VWAP weights each price by shares traded.
					</small>
					{!replaying && (
						<button type="button" onClick={() => openMarket(primary.id)}>
							Open market <ArrowUpRight size={16} />
						</button>
					)}
					<button
						type="button"
						disabled={!series.some((s) => s.bars.length)}
						onClick={() =>
							downloadCsv(
								replaying ? "pulsex-replay.csv" : "pulsex-insights.csv",
								seriesCsv(snapshot, series, side),
							)
						}
					>
						{replaying ? "Export revealed CSV" : "Export history CSV"}
					</button>
				</article>
			</aside>
			{series.length > 1 && (
				<Comparison {...{ series, slot, choose, openMarket, replaying }} />
			)}
		</div>
	);
}
