import type { Series, Snapshot } from "../../../../packages/contracts/insights";
import { colors } from "./compare";
import { stamp } from "./model";

export function Plot({
	frozen,
	snapshot,
	series,
	slot,
	inspect,
}: {
	snapshot: Snapshot;
	series: Series[];
	slot: number;
	frozen: boolean;
	inspect: (n: number) => void;
}) {
	const { count, seconds } = snapshot;
	const candles = series[0].bars;
	const all = series.flatMap((s) => s.bars);
	if (!all.length)
		return (
			<div className="empty">
				{frozen ? "No trades revealed yet" : "No trades in this window"}
			</div>
		);
	const min = Math.min(...all.map((b) => b.low)),
		max = Math.max(...all.map((b) => b.high));
	const step = Math.min(25, Math.max(2, Math.ceil((max - min + 4) / 4)));
	const floor = Math.max(
		0,
		Math.min(100 - 4 * step, Math.round((max + min) / 2) - 2 * step),
	);
	const x = (n: number) => ((n + 0.5) * 1000) / count;
	const y = (p: number) => 4 + (1 - (p - floor) / (step * 4)) * 232;
	const width = 710 / count;
	const peak = Math.max(1, ...candles.map((b) => b.volume));
	const selected = candles.find((b) => b.slot === slot);
	function pick(e: React.PointerEvent<HTMLDivElement>) {
		if (frozen) return;
		const rect = e.currentTarget.getBoundingClientRect();
		inspect(
			Math.max(
				0,
				Math.min(
					count - 1,
					Math.floor(((e.clientX - rect.left) / rect.width) * count),
				),
			),
		);
	}
	return (
		<div className="studyPlot">
			<div className="studyGraph" onPointerDown={pick} onPointerMove={pick}>
				{[0, 1, 2, 3, 4].map((i) => (
					<span
						key={i}
						className="studyTick"
						style={{ top: (y(floor + i * step) / 328) * 100 + "%" }}
					>
						{floor + i * step}%
					</span>
				))}
				<svg
					viewBox="0 0 1000 328"
					preserveAspectRatio="none"
					aria-hidden="true"
				>
					{[0, 1, 2, 3, 4].map((i) => (
						<line
							key={i}
							x1="0"
							x2="1000"
							y1={y(floor + i * step)}
							y2={y(floor + i * step)}
							stroke="var(--line)"
						/>
					))}
					<rect
						x={x(slot) - 500 / count}
						width={1000 / count}
						height="328"
						fill="var(--line)"
					/>
					{series.length > 1 ? (
						<>
							{series.map((s, index) => (
								<g className="priceLines" key={s.id} color={colors[index]}>
									{s.bars.map((bar, i) => {
										const prior = s.bars[i - 1];
										return (
											<g key={bar.slot}>
												{prior && prior.slot === bar.slot - 1 && (
													<line
														x1={x(prior.slot)}
														y1={y(prior.close)}
														x2={x(bar.slot)}
														y2={y(bar.close)}
														stroke="currentColor"
														strokeWidth="2"
														vectorEffect="non-scaling-stroke"
													/>
												)}
												<circle
													cx={x(bar.slot)}
													cy={y(bar.close)}
													r={slot === bar.slot ? 5 : 2.6}
													fill="currentColor"
												/>
											</g>
										);
									})}
								</g>
							))}
							{candles.map((b) => (
								<rect
									key={b.slot}
									x={x(b.slot) - width / 2}
									width={width}
									height={(60 * b.volume) / peak}
									y={328 - (60 * b.volume) / peak}
									fill={colors[0]}
									opacity=".6"
								/>
							))}
						</>
					) : (
						candles.map((b) => {
							const height = Math.max(1, Math.abs(y(b.close) - y(b.open)));
							const volume = (60 * b.volume) / peak;
							return (
								<g
									key={b.slot}
									color={
										b.close >= b.open ? "var(--positive)" : "var(--negative)"
									}
								>
									<line
										x1={x(b.slot)}
										x2={x(b.slot)}
										y1={y(b.high)}
										y2={y(b.low)}
										vectorEffect="non-scaling-stroke"
										stroke="currentColor"
									/>
									<rect
										x={x(b.slot) - width / 2}
										y={Math.min(y(b.open), y(b.close))}
										width={width}
										height={Math.max(2, height)}
										fill="currentColor"
									/>
									<rect
										x={x(b.slot) - width / 2}
										width={width}
										y={328 - volume}
										height={volume}
										fill="currentColor"
										opacity=".6"
									/>
								</g>
							);
						})
					)}
					<line
						x1={x(slot)}
						x2={x(slot)}
						y1="0"
						y2="328"
						stroke="var(--dim)"
						strokeDasharray="5 4"
					/>
				</svg>
				<span className="studyVolume">Volume</span>
				<input
					type="range"
					disabled={frozen}
					value={slot}
					min={0}
					max={count - 1}
					aria-label="Inspect interval"
					aria-valuetext={
						stamp(snapshot, slot) +
						" UTC · " +
						(selected
							? selected.close + "% close, " + selected.volume + " shares"
							: "No trades")
					}
					onChange={(e) => inspect(+e.target.value)}
				/>
			</div>
			<div className="between studyTimes">
				{[0, 0.25, 0.5, 0.75, 1].map((f) => (
					<span key={f}>
						{seconds >= 3600
							? stamp(snapshot, Math.round(f * count) - 1).slice(5, 10)
							: stamp(snapshot, Math.round(f * count) - 1).slice(11, 16)}
					</span>
				))}
			</div>
		</div>
	);
}
