import { ArrowLeftRight, Copy, RotateCcw } from "lucide-react";
import { preset, type Scenario, type Preset, type Outcome } from "./model";
export const amount = (n: number) => n.toLocaleString("en-US") + " cr";
export function Difference({ delta }: { delta: number }) {
	return (
		<b className={delta > 0 ? "yes" : delta < 0 ? "no" : ""}>
			{delta > 0 ? "+" : ""}
			{amount(delta)}
		</b>
	);
}
type Case = { value: Scenario; total: number; change: (s: Scenario) => void };
function Choice({ label, value, total, change }: Case & { label: string }) {
	return (
		<div className="caseChoice">
			<small>Case {label}</small>
			<b>{amount(total)}</b>
			<select
				aria-label={"Case " + label + " preset"}
				value={value.choices.size ? "custom" : value.preset}
				onChange={(e) => change(preset(e.target.value as Preset))}
			>
				{value.choices.size > 0 && (
					<option disabled value="custom">
						Custom
					</option>
				)}
				{["Minimum", "Maximum", "All void"].map((k) => (
					<option key={k}>{k}</option>
				))}
			</select>
		</div>
	);
}
export function Cases({ a, b }: { a: Case; b: Case }) {
	return (
		<article className="casePanel">
			<div className="between">
				<h3>Compare outcomes</h3>
				<div className="caseActions">
					<button type="button" onClick={() => b.change(a.value)}>
						<Copy size={14} />
						Copy A to B
					</button>
					<button
						type="button"
						onClick={() => {
							a.change(b.value);
							b.change(a.value);
						}}
					>
						<ArrowLeftRight size={15} />
						Swap
					</button>
					<button
						type="button"
						onClick={() => {
							a.change(preset("All void"));
							b.change(preset("Maximum"));
						}}
					>
						<RotateCcw size={14} />
						Reset cases
					</button>
				</div>
			</div>
			<div className="caseGrid">
				<Choice label="A" {...a} />
				<Choice label="B" {...b} />
				<div className="caseDelta" aria-live="polite">
					<small>Difference · B − A</small>
					<Difference delta={b.total - a.total} />
				</div>
			</div>
			<p>
				Presets follow your holdings. Individual choices last until you leave
				this view or the holding closes. No orders are placed.
			</p>
		</article>
	);
}
export function OutcomeField({
	label,
	title,
	value,
	change,
	credits,
}: {
	label: string;
	title: string;
	value: Outcome;
	change: (o: Outcome) => void;
	credits: number;
}) {
	return (
		<label>
			<span>Case {label}</span>
			<select
				aria-label={"Case " + label + " for " + title}
				value={value}
				onChange={(e) => change(e.target.value as Outcome)}
			>
				{["YES", "NO", "VOID"].map((outcome) => (
					<option key={outcome}>{outcome}</option>
				))}
			</select>
			<b>{amount(credits)}</b>
		</label>
	);
}
