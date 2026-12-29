import { Bookmark } from "lucide-react";
import {
	type Criteria,
	orders,
	directions,
	deadlines,
	defaults,
} from "../../../../packages/contracts/screener";
export function Filters({
	criteria: c,
	update,
}: {
	criteria: Criteria;
	update: (next: Criteria) => void;
}) {
	const choices = (
		field: "order" | "direction" | "deadline",
		label: string,
		list: readonly string[],
	) => (
		<label>
			{label}
			<select
				value={c[field]}
				onChange={(e) => update({ ...c, [field]: e.target.value })}
			>
				{list.map((option) => (
					<option key={option}>{option}</option>
				))}
			</select>
		</label>
	);
	const number = (
		field: "min" | "max" | "volume",
		label: string,
		limit: number,
	) => (
		<label>
			{label}
			<input
				type="number"
				min={0}
				max={limit}
				inputMode="numeric"
				value={c[field]}
				onFocus={(e) => e.target.select()}
				onChange={(e) =>
					update({
						...c,
						[field]: Math.min(limit, Math.max(0, Math.trunc(+e.target.value))),
					})
				}
			/>
		</label>
	);
	return (
		<article className="scanFilters">
			<div className="scanMain">
				<label>
					Search
					<input
						type="search"
						placeholder="Find a market"
						value={c.query}
						maxLength={160}
						onChange={(e) => update({ ...c, query: e.target.value })}
					/>
				</label>
				{choices("order", "Rank by", orders)}
				{choices("direction", "Price move", directions)}
				{choices("deadline", "Closing", deadlines)}
			</div>
			<div className="scanLimits">
				{number("min", "Min price %", 100)}
				{number("max", "Max price %", 100)}
				{number("volume", "Min shares", 999999999)}
				<button
					type="button"
					aria-pressed={c.savedOnly}
					onClick={() => update({ ...c, savedOnly: !c.savedOnly })}
				>
					<Bookmark size={15} />
					Saved only
				</button>
				<button
					type="button"
					className="clearScan"
					onClick={() => update({ ...defaults, range: c.range, side: c.side })}
				>
					Clear filters
				</button>
			</div>
			{c.min > c.max && (
				<p role="alert">Minimum price must be at or below maximum price.</p>
			)}
		</article>
	);
}
