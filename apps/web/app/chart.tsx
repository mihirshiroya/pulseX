import { useState } from "react";
import { ChartSpline } from "lucide-react";
type Point = { price: number; at?: string };
const clock = (at?: string) =>
	at
		? new Date(at).toLocaleTimeString("en-GB", {
				hour: "2-digit",
				minute: "2-digit",
				second: "2-digit",
			})
		: "";
export function PriceChart({ points }: { points: Point[] }) {
	const [position, inspect] = useState<number>();
	const n = points.length;
	if (!n)
		return (
			<div className="empty chartEmpty">
				<ChartSpline />
				Waiting for the first trade
			</div>
		);
	const prices = points.map((p) => p.price);
	const min = Math.min(...prices),
		max = Math.max(...prices);
	const step = Math.min(25, Math.max(2, Math.ceil((max - min + 4) / 4)));
	const low = Math.max(
		0,
		Math.min(100 - 4 * step, Math.round((max + min) / 2) - 2 * step),
	);
	const x = (i: number) => (n === 1 ? 500 : (i * 1000) / (n - 1)),
		y = (v: number) => (1 - (v - low) / (step * 4)) * 100;
	const line = prices.map((price, i) => x(i) + "," + y(price)).join(" ");
	const i = position === undefined ? n - 1 : Math.round(position * (n - 1));
	const point = points[i];
	const labels = [
		...new Set([0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * (n - 1)))),
	];
	return (
		<div className="chart">
			<div
				className="plot"
				onPointerMove={(e) => {
					const b = e.currentTarget.getBoundingClientRect();
					inspect(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)));
				}}
				onPointerLeave={() => inspect(undefined)}
			>
				{[4, 3, 2, 1, 0].map((k) => (
					<div className="guide" key={k} style={{ top: (4 - k) * 25 + "%" }}>
						<span>{low + k * step}%</span>
					</div>
				))}
				<svg
					viewBox="0 0 1000 100"
					preserveAspectRatio="none"
					role="img"
					aria-label={`YES prices from ${min} to ${max} percent. Latest ${prices[n - 1]} percent.`}
				>
					<defs>
						<linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
							<stop stopColor="currentColor" stopOpacity=".38" />
							<stop offset="1" stopColor="currentColor" stopOpacity=".015" />
						</linearGradient>
					</defs>
					{n > 1 && (
						<>
							<polygon
								points={"0,100 " + line + " 1000,100"}
								fill="url(#wash)"
							/>
							<polyline
								points={line}
								vectorEffect="non-scaling-stroke"
								fill="none"
								stroke="currentColor"
								strokeWidth="2.4"
								strokeLinejoin="round"
							/>
						</>
					)}
				</svg>
				<span
					className="dot"
					style={{ left: x(i) / 10 + "%", top: y(point.price) + "%" }}
				/>
				{position !== undefined && (
					<div className="cursor" style={{ left: x(i) / 10 + "%" }}>
						<b style={{ right: position > 0.65 ? 6 : undefined }}>
							{clock(point.at)} · {point.price}%
						</b>
					</div>
				)}
			</div>
			<div className="times">
				{labels.map((j) => (
					<span key={j}>{clock(points[j].at)}</span>
				))}
			</div>
		</div>
	);
}
