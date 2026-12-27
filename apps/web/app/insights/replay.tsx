import { useEffect, useState, useRef } from "react";
import {
	ChevronLeft,
	ChevronRight,
	Play,
	Pause,
	RotateCcw,
} from "lucide-react";
import { stamp } from "./model";
import type { Snapshot } from "../../../../packages/contracts/insights";

export function Replay({
	snapshot,
	position,
	seek,
	exit,
}: {
	snapshot: Snapshot;
	position: number;
	seek: (n: number) => void;
	exit: () => void;
}) {
	const [playing, play] = useState(false);
	const [speed, rate] = useState(1);
	const last = snapshot.count - 1;
	const timeline = useRef<HTMLInputElement>(null);
	useEffect(() => {
		timeline.current?.focus();
	}, []);
	useEffect(() => {
		if (!playing) return;
		if (position >= last) {
			play(false);
			return;
		}
		const timer = setTimeout(() => seek(position + 1), 1000 / speed);
		return () => clearTimeout(timer);
	}, [playing, speed, position, last, seek]);
	function jump(to: number) {
		play(false);
		seek(to);
	}
	return (
		<section className="replay">
			<div className="between">
				<b>
					Replay · {position + 1} / {snapshot.count}
				</b>
				<button type="button" onClick={exit}>
					Exit replay
				</button>
			</div>
			<small>
				Through {stamp(snapshot, position)} UTC · {snapshot.seconds / 60} min
				per step
			</small>
			<input
				type="range"
				ref={timeline}
				aria-label="Replay timeline"
				aria-valuetext={stamp(snapshot, position) + " UTC"}
				min={0}
				max={last}
				value={position}
				onChange={(e) => jump(+e.target.value)}
			/>
			<div className="replayControls">
				<button
					type="button"
					aria-label="Restart replay"
					title="Restart replay"
					onClick={() => jump(0)}
				>
					<RotateCcw size={16} />
				</button>
				<button
					type="button"
					aria-label="Previous interval"
					disabled={position === 0}
					onClick={() => jump(position - 1)}
				>
					<ChevronLeft size={17} />
				</button>
				<button
					className="primary"
					type="button"
					disabled={position === last}
					onClick={() => play(!playing)}
				>
					{playing ? <Pause size={16} /> : <Play size={16} />}
					{playing ? "Pause" : "Play"}
				</button>
				<button
					type="button"
					aria-label="Next interval"
					disabled={position === last}
					onClick={() => jump(position + 1)}
				>
					<ChevronRight size={17} />
				</button>
				<select
					aria-label="Playback speed"
					value={speed}
					onChange={(e) => rate(+e.target.value)}
				>
					{[0.5, 1, 2, 4].map((v) => (
						<option key={v} value={v}>
							{v}×
						</option>
					))}
				</select>
			</div>
		</section>
	);
}
