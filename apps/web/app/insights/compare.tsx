import { useState } from "react";
import { Plus, X, ArrowUpRight } from "lucide-react";
import type { Series } from "../../../../packages/contracts/insights";
import type { Market } from "../admin";
import { summarize } from "./model";

export const colors = ["var(--accent)", "var(--positive)", "var(--lavender)"];

export function ComparePicker({
	markets,
	ids,
	select,
}: {
	markets: Market[];
	ids: string[];
	select: (ids: string[]) => void;
}) {
	const [open, toggle] = useState(false);
	const [query, search] = useState("");
	const [limit, more] = useState(6);
	const available = markets.filter((m) => !ids.includes(m.id));
	const choices = available.filter((m) =>
		m.title.toLowerCase().includes(query.trim().toLowerCase()),
	);
	function reset() {
		search("");
		more(6);
		toggle(false);
	}
	return (
		<div className="comparePicker">
			<div className="compareTags">
				{ids.length > 1 &&
					ids.map((id, i) => (
						<span key={id} className="compareTag">
							<i style={{ background: colors[i] }} />
							{markets.find((m) => m.id === id)?.title}
							{i > 0 && (
								<button
									type="button"
									aria-label={
										"Remove " + markets.find((m) => m.id === id)?.title
									}
									onClick={() => select(ids.filter((v) => v !== id))}
								>
									<X size={15} />
								</button>
							)}
						</span>
					))}
				{ids.length < 3 && available.length > 0 && (
					<button
						type="button"
						className="compareToggle"
						aria-expanded={open}
						onClick={() => (open ? reset() : toggle(true))}
					>
						{open ? <X size={16} /> : <Plus size={16} />}{" "}
						{open ? "Close search" : "Compare markets"}
					</button>
				)}
			</div>
			{open && ids.length < 3 && (
				<div className="marketChoices">
					<input
						type="search"
						aria-label="Find a market to compare"
						placeholder="Search for a second or third market"
						value={query}
						onChange={(e) => {
							search(e.target.value);
							more(6);
						}}
						onKeyDown={(e) => {
							if (e.key === "Escape") reset();
						}}
					/>
					{!choices.length && <p>No matching markets</p>}
					{choices.slice(0, limit).map((m) => (
						<button
							type="button"
							key={m.id}
							aria-label={"Add " + m.title}
							onClick={() => {
								select([...ids, m.id]);
								reset();
							}}
						>
							<Plus size={15} />
							{m.title}
							<small>{m.status}</small>
						</button>
					))}
					{choices.length > limit && (
						<button type="button" onClick={() => more(limit + 10)}>
							More results
						</button>
					)}
				</div>
			)}
		</div>
	);
}

export function Comparison({
	replaying,
	series,
	slot,
	choose,
	openMarket,
}: {
	series: Series[];
	slot: number;
	replaying: boolean;
	choose: (id: string) => void;
	openMarket: (id: string) => void;
}) {
	return (
		<article className="comparisonGrid">
			<h3>Market comparison</h3>
			<p>
				The primary market sets the window. Selected prices refer to the
				inspected interval.
			</p>
			{series.map((s, i) => {
				const stats = summarize(s.bars);
				const selected = s.bars.find((b) => b.slot === slot);
				return (
					<section className="compareRow" key={s.id}>
						<div className="seriesTitle">
							<i style={{ background: colors[i] }} />
							<button
								type="button"
								disabled={replaying}
								onClick={() => openMarket(s.id)}
							>
								{s.title}
								{!replaying && <ArrowUpRight size={15} />}
							</button>
						</div>
						<dl>
							<div>
								<dt>Selected</dt>
								<dd>{selected ? selected.close + "%" : "—"}</dd>
							</div>
							<div>
								<dt>Last close</dt>
								<dd>{stats ? stats.close + "%" : "—"}</dd>
							</div>
							<div>
								<dt>Change</dt>
								<dd>
									{stats
										? (stats.change > 0 ? "+" : "") + stats.change + " pp"
										: "—"}
								</dd>
							</div>
							<div>
								<dt>VWAP</dt>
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
						{i === 0 ? (
							<small>Primary</small>
						) : (
							<button
								type="button"
								disabled={replaying}
								onClick={() => choose(s.id)}
							>
								Make primary
							</button>
						)}
					</section>
				);
			})}
		</article>
	);
}
