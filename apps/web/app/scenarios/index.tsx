import { ArrowUpRight, ChartNoAxesColumn } from "lucide-react";
import { exposure, type Positions } from "./model";
const amount = (n: number) => n.toLocaleString("en-US") + " cr";
export function Scenarios({
	positions,
	titleFor,
	openMarket,
	explore,
}: {
	positions: Positions;
	titleFor: (id: string) => string;
	openMarket: (id: string) => void;
	explore: () => void;
}) {
	const { rows, low, high, swing } = exposure(positions);
	if (!rows.length)
		return (
			<article className="empty">
				<ChartNoAxesColumn />
				<h2>No holdings to model</h2>
				<p>Filled purchases will appear here until sold or settled.</p>
				<button type="button" onClick={explore}>
					Explore markets
				</button>
			</article>
		);
	return (
		<div className="scenarios">
			<article className="scenarioSummary">
				<div>
					<h2>Settlement range</h2>
					<p>
						Gross payouts if you hold every share through settlement. Includes
						shares reserved for sale. Excludes your balance, purchase costs and
						unfilled orders.
					</p>
				</div>
				<div className="scenarioRange">
					<div>
						<small>Minimum</small>
						<b>{amount(low)}</b>
					</div>
					<div>
						<small>Maximum</small>
						<b>{amount(high)}</b>
					</div>
					<div>
						<small>Payout swing</small>
						<b>{amount(swing)}</b>
					</div>
				</div>
			</article>
			<article className="scenarioTable">
				<h3>Exposure by market</h3>
				<p>
					One YES and one NO form a pair worth 100 cr in every outcome. The bars
					show how much each market contributes to the total payout swing.
				</p>
				{rows.map((r) => (
					<section key={r.id} className="scenarioRow">
						<div className="scenarioTitle">
							<button type="button" onClick={() => openMarket(r.id)}>
								{titleFor(r.id)}
								<ArrowUpRight size={15} />
							</button>
							<small>
								{r.YES} YES · {r.NO} NO · {r.reserved} reserved
							</small>
							<small>
								{r.pairs} {r.pairs === 1 ? "pair" : "pairs"} ·{" "}
								{r.net === 0
									? "Balanced"
									: Math.abs(r.net) + (r.net > 0 ? " extra YES" : " extra NO")}
							</small>
						</div>
						<div className="swingShare">
							<div className="between">
								<b>{amount(r.swing)}</b>
								<small>{+r.weight.toFixed(1)}%</small>
							</div>
							<div aria-hidden="true">
								<span style={{ width: r.weight + "%" }} />
							</div>
						</div>
						<dl className="scenarioMatrix">
							{(["YES", "NO", "VOID"] as const).map((k) => (
								<div key={k}>
									<dt>{k} payout</dt>
									<dd>{amount(r.payout[k])}</dd>
								</div>
							))}
						</dl>
					</section>
				))}
			</article>
		</div>
	);
}
