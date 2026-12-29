import { useState, useEffect } from "react";
import {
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
const movement = (r: ScanRow) => (r.last ?? 0) - (r.open ?? 0);
function Result({
	row,
	openMarket,
}: {
	row: ScanRow;
	openMarket: (id: string) => void;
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
					<dt>Last YES</dt>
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
		</section>
	);
}
type Props = { openMarket: (id: string) => void; back: () => void };
export function Screener({ openMarket, back }: Props) {
	const [range, period] = useState<WindowKey>("24h");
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
	return (
		<div className="scan">
			<div className="between scanHead">
				<button type="button" onClick={back}>
					<ArrowLeft size={16} />
					Market list
				</button>
				{data && <small>As of {utc(data.asOf)}</small>}
				<div className="seg">
					{(Object.keys(windows) as WindowKey[]).map((k) => (
						<button
							key={k}
							type="button"
							aria-pressed={k === range}
							onClick={() => period(k)}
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
			{data ? (
				<>
					<Summary rows={data.rows} />
					<article className="scanResults">
						<h3>Open markets</h3>
						<p>
							Change runs from first to last trade in this window. Trends show
							interval closes. Gaps mean no trades.
						</p>
						{data.rows.slice(0, limit).map((row) => (
							<Result key={row.id} row={row} openMarket={openMarket} />
						))}
						{!data.rows.length && (
							<p className="empty">No open markets right now.</p>
						)}
						{data.rows.length > limit && (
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
