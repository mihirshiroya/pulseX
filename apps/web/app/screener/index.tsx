import { Exports } from "./exports";
import { screen, movement } from "./model";
import { Saved } from "./saved";
import { Filters } from "./filters";
import {
	defaults,
	type Criteria,
	type Shortlist,
} from "../../../../packages/contracts/screener";
import { useState, useEffect } from "react";
import {
	Bookmark,
	Plus,
	Check,
	ArrowLeft,
	ArrowUpRight,
	RefreshCw,
	Activity,
	ChartNoAxesColumn,
	Layers,
} from "lucide-react";
import type { Scan, ScanRow } from "../../../../packages/contracts/screener";
import {
	windows,
	type WindowKey,
} from "../../../../packages/contracts/insights";
const utc = (text: string) => text.slice(0, 16).replace("T", " ") + " UTC";
const format = (n: number) => n.toLocaleString("en-US");
function Trend({ row }: { row: ScanRow }) {
	const points = row.trend;
	if (!points.length) return <small>No trades</small>;
	const min = row.low ?? 0,
		max = row.high ?? 0;
	const x = (slot: number) => 4 + slot * 6;
	const y = (price: number) =>
		21 - (32 * (price - (max + min) / 2)) / Math.max(4, max - min);
	return (
		<svg viewBox="0 0 146 42" aria-hidden="true">
			<path d="M4 21H142" stroke="var(--line-hi)" strokeDasharray="3 5" />
			{points.map(({ slot, price }, i) => {
				const prev = points[i - 1];
				return (
					<g key={slot}>
						{prev && slot === prev.slot + 1 && (
							<line
								x1={x(prev.slot)}
								y1={y(prev.price)}
								x2={x(slot)}
								y2={y(price)}
								stroke="currentColor"
								strokeWidth="2"
							/>
						)}
						<circle
							cx={x(slot)}
							cy={y(price)}
							r={i === points.length - 1 ? 3 : 1.8}
							fill="currentColor"
						/>
					</g>
				);
			})}
		</svg>
	);
}
function Summary({ rows }: { rows: ScanRow[] }) {
	const active = rows.filter((r) => r.trades);
	return (
		<article className="scanSummary">
			<div>
				<small>
					<Layers size={16} />
					Open markets
				</small>
				<b>{format(rows.length)}</b>
				<small>{active.length} with trades</small>
			</div>
			<div>
				<small>
					<ChartNoAxesColumn size={16} />
					Shares traded
				</small>
				<b>{format(rows.reduce((n, r) => n + r.volume, 0))}</b>
				<small>
					{format(rows.reduce((n, r) => n + r.trades, 0))} executions
				</small>
			</div>
			<div>
				<small>
					<Activity size={16} />
					Price moves
				</small>
				<b>
					<span className="yes">
						↑ {active.filter((r) => movement(r) > 0).length}
					</span>{" "}
					<span className="no">
						↓ {active.filter((r) => movement(r) < 0).length}
					</span>
				</b>
				<small>
					{active.filter((r) => movement(r) === 0).length} unchanged
				</small>
			</div>
		</article>
	);
}
function Result({
	row,
	openMarket,
	side,
	saved,
	bookmark,
	selected,
	toggle,
	full,
}: {
	row: ScanRow;
	openMarket: Props["openMarket"];
	side: Criteria["side"];
	saved: boolean;
	bookmark: Props["bookmark"];
	selected: boolean;
	toggle: () => void;
	full: boolean;
}) {
	const delta = movement(row);
	const tone = delta > 0 ? "yes" : delta < 0 ? "no" : "";
	return (
		<section className="scanRow">
			<div className="scanTitle">
				<button type="button" onClick={() => openMarket(row.id)}>
					{row.title} <ArrowUpRight size={15} />
				</button>
				<small>Closes {utc(row.closes)}</small>
			</div>
			<div className={"scanTrend " + tone}>
				<Trend row={row} />
			</div>
			<dl>
				<div>
					<dt>Last {side}</dt>
					<dd>{row.last === null ? "—" : row.last + "%"}</dd>
				</div>
				<div>
					<dt>Change</dt>
					<dd className={tone}>
						{row.last === null ? "—" : (delta > 0 ? "+" : "") + delta + " pp"}
					</dd>
				</div>
				<div>
					<dt>Low / high</dt>
					<dd>{row.low === null ? "—" : row.low + " / " + row.high + "%"}</dd>
				</div>
				<div>
					<dt>Shares</dt>
					<dd>{format(row.volume)}</dd>
				</div>
				<div>
					<dt>Trades</dt>
					<dd>{format(row.trades)}</dd>
				</div>
			</dl>
			<div className="scanActions">
				<button
					type="button"
					aria-pressed={saved}
					aria-label={"Bookmark " + row.title}
					title="Bookmark in this browser"
					onClick={() => bookmark(row.id)}
				>
					<Bookmark size={16} fill={saved ? "currentColor" : "none"} />
				</button>
				<button
					type="button"
					aria-pressed={selected}
					aria-label={"Compare " + row.title}
					title="Add to comparison"
					disabled={full && !selected}
					onClick={toggle}
				>
					{selected ? <Check size={16} /> : <Plus size={16} />}Compare
				</button>
			</div>
		</section>
	);
}
type Props = {
	token?: string;
	openMarket: (id: string) => void;
	back: () => void;
	saved: string[];
	bookmark: (id: string) => void;
	analyze: (s: Shortlist) => void;
};
export function Screener({
	token,
	openMarket,
	back,
	saved,
	bookmark,
	analyze,
}: Props) {
	const [criteria, set] = useState(defaults);
	const { range, side } = criteria;
	const [selected, select] = useState<string[]>([]);
	function update(next: Criteria) {
		more(20);
		set(next);
	}
	const [version, refresh] = useState(0);
	const [result, store] = useState<{ key: string; scan?: Scan }>();
	const key = range + "-" + version;
	useEffect(() => {
		const request = new AbortController();
		fetch("/markets/discovery/screen?range=" + range, {
			signal: request.signal,
		})
			.then(async (r) => {
				if (!r.ok) throw Error();
				const scan = await r.json();
				if (!request.signal.aborted) store({ key, scan });
			})
			.catch(() => {
				if (!request.signal.aborted) store({ key });
			});
		return () => request.abort();
	}, [key, range]);
	const data = result?.key === key ? result.scan : undefined;
	const [limit, more] = useState(20);
	const { rows, visible } = data
		? screen(data, criteria, saved)
		: { rows: [], visible: [] };
	const ids = selected.filter((id) => rows.some((r) => r.id === id));

	return (
		<div className="scan">
			<div className="between scanHead">
				<button type="button" onClick={back}>
					<ArrowLeft size={16} />
					Market list
				</button>
				{data && <small>As of {utc(data.asOf)}</small>}
				<div className="seg">
					{(["YES", "NO"] as const).map((s) => (
						<button
							type="button"
							key={s}
							aria-pressed={side === s}
							onClick={() => update({ ...criteria, side: s })}
						>
							{s}
						</button>
					))}
				</div>
				<div className="seg">
					{(Object.keys(windows) as WindowKey[]).map((k) => (
						<button
							key={k}
							type="button"
							aria-pressed={k === range}
							onClick={() => update({ ...criteria, range: k })}
						>
							{k}
						</button>
					))}
				</div>
				<button
					type="button"
					aria-label="Refresh screener"
					onClick={() => refresh((v) => v + 1)}
				>
					<RefreshCw size={16} />
				</button>
			</div>
			{token && (
				<Saved
					key={token}
					token={token}
					criteria={criteria}
					apply={(next) => {
						update(next);
						select([]);
						refresh((v) => v + 1);
					}}
				/>
			)}
			{data ? (
				<>
					<Summary rows={rows} />
					<Filters {...{ criteria, update }} />
					{ids.length > 0 && (
						<div className="scanTray">
							<div>
								{ids.map((id) => (
									<button
										type="button"
										key={id}
										onClick={() => select(ids.filter((v) => v !== id))}
										aria-label={
											"Remove " + rows.find((r) => r.id === id)?.title
										}
									>
										{rows.find((r) => r.id === id)?.title} ×
									</button>
								))}
							</div>
							<button
								type="button"
								className="primary"
								onClick={() => analyze({ ids, range, side })}
							>
								Open Insights ({ids.length}/3)
								<ArrowUpRight size={15} />
							</button>
						</div>
					)}
					<article className="scanResults">
						<div className="between scanMatches">
							<h3>Matching markets · {visible.length}</h3>
							<Exports rows={visible} criteria={criteria} asOf={data.asOf} />
						</div>
						<p>
							Change runs from first to last trade in this window. Trends show
							interval closes. Gaps mean no trades.
						</p>
						{visible.slice(0, limit).map((row) => (
							<Result
								key={row.id}
								{...{ row, side, openMarket, bookmark }}
								saved={saved.includes(row.id)}
								selected={ids.includes(row.id)}
								full={ids.length >= 3}
								toggle={() =>
									select(
										ids.includes(row.id)
											? ids.filter((id) => id !== row.id)
											: [...ids, row.id],
									)
								}
							/>
						))}
						{!visible.length && data.rows.length > 0 && (
							<p className="empty">No markets match these filters.</p>
						)}
						{!data.rows.length && (
							<p className="empty">No open markets right now.</p>
						)}
						{visible.length > limit && (
							<button type="button" onClick={() => more((n) => n + 20)}>
								Show more markets
							</button>
						)}
					</article>
				</>
			) : result?.key === key ? (
				<article role="alert">
					Could not load open markets.
					<button type="button" onClick={() => refresh((v) => v + 1)}>
						Retry
					</button>
				</article>
			) : (
				<p role="status">Loading open markets…</p>
			)}
		</div>
	);
}
