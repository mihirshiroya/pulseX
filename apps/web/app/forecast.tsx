import { useEffect, useState, useRef } from "react";
import { NotebookPen, ChevronDown, LockKeyhole } from "lucide-react";
import type { Market } from "./admin";

export type Revision = {
	market: string;
	revision: number;
	probability: number;
	price: number | null;
	note: string;
	recorded: string;
};
export type ForecastApi = (path: string, body?: object) => Promise<unknown>;

export function difference(probability: number, price: number | null) {
	if (price === null) return "No trade yet";
	const gap = probability - price;
	return gap === 0
		? "Matches last trade"
		: Math.abs(gap) +
				" pp " +
				(gap > 0 ? "above" : "below") +
				" " +
				price +
				"%";
}
type Props = {
	market: Market;
	api: ForecastApi;
	last?: number;
	signIn?: () => void;
	initialOpen?: boolean;
};
export function Forecast({ signIn, initialOpen = false, ...props }: Props) {
	const [open, setOpen] = useState(initialOpen);
	const control = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (initialOpen) control.current?.focus();
	}, [initialOpen]);

	return (
		<section className="forecast">
			<button
				type="button"
				ref={control}
				className="forecastToggle"
				aria-expanded={open}
				onClick={signIn ?? (() => setOpen(!open))}
			>
				<NotebookPen size={17} />
				My forecast
				<ChevronDown size={16} />
			</button>
			{open && !signIn && <Editor {...props} />}
		</section>
	);
}

function Editor({ market, api, last }: Props) {
	const [rows, setRows] = useState<Revision[]>();
	const [probability, change] = useState("50");
	const [note, write] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, fail] = useState("");
	const [notice, tell] = useState("");
	const [refresh, reload] = useState(0);
	const path = "/me/forecasts/" + encodeURIComponent(market.id);
	const current = rows?.[0];
	const oldest = rows?.at(-1)?.revision ?? 0;
	const available =
		market.status === "active" && Date.parse(market.closes) > Date.now();
	useEffect(() => {
		let active = true;
		fail("");
		api(path)
			.then((data) => {
				if (!active) return;
				const items = data as Revision[];
				setRows(items);
				if (items[0]) {
					change(String(items[0].probability));
					write(items[0].note);
				}
			})
			.catch(() => {
				if (active) fail("Could not load your private forecast.");
			});
		return () => {
			active = false;
		};
	}, [path, refresh]);
	async function save() {
		if (busy || !rows) return;
		setBusy(true);
		fail("");
		tell("");
		try {
			const saved = (await api(path, {
				previous: current?.revision ?? 0,
				probability: Number(probability),
				note,
			})) as Revision;
			setRows([saved, ...rows]);
			write(saved.note);
			tell("Forecast saved");
		} catch (e) {
			fail(
				e instanceof Error && e.message === "forecast conflict"
					? "The market closed, paused or another revision was saved. Reload to check."
					: "Save failed. Check your connection and retry.",
			);
		} finally {
			setBusy(false);
		}
	}
	async function more() {
		if (!rows || busy) return;
		setBusy(true);
		fail("");
		try {
			const older = (await api(path + "?before=" + oldest)) as Revision[];
			setRows([...rows, ...older]);
		} catch {
			fail("Could not load older revisions.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<div className="forecastBody">
			<small>
				<LockKeyhole size={13} /> Private to you · No credits spent
			</small>
			{error && (
				<div role="alert">
					{error}{" "}
					<button
						type="button"
						disabled={busy}
						onClick={() => {
							setRows(undefined);
							reload(refresh + 1);
							tell("");
						}}
					>
						Reload saved forecast
					</button>
				</div>
			)}
			{!rows && !error && <p>Loading forecast…</p>}
			{rows && available && (
				<form
					onSubmit={(e) => {
						e.preventDefault();
						save();
					}}
				>
					<label className="between">
						YES probability (%)
						<input
							type="number"
							required
							min="0"
							max="100"
							value={probability}
							disabled={busy}
							onChange={(e) => {
								change(e.target.value);
								tell("");
							}}
						/>
					</label>
					<input
						type="range"
						aria-label="Adjust YES probability"
						min="0"
						max="100"
						disabled={busy}
						value={probability || "0"}
						onChange={(e) => {
							change(e.target.value);
							tell("");
						}}
					/>
					<span>
						{probability !== "" &&
						Number.isInteger(+probability) &&
						+probability >= 0 &&
						+probability <= 100
							? difference(+probability, last ?? null)
							: "Enter a whole number from 0 to 100."}
					</span>
					<label>
						Reasoning (optional)
						<textarea
							rows={3}
							maxLength={500}
							placeholder="What evidence led you here?"
							disabled={busy}
							value={note}
							onChange={(e) => {
								write(e.target.value);
								tell("");
							}}
						/>
					</label>
					<div className="between">
						<button
							type="submit"
							className="primary"
							disabled={
								busy ||
								!!(
									current &&
									String(current.probability) === probability &&
									current.note === note.trim()
								)
							}
						>
							{current ? "Save revision" : "Save forecast"}
						</button>
						<small role="status">{notice}</small>
					</div>
				</form>
			)}
			{rows && !available && (
				<p>
					Forecasting is closed for this market.
					{!rows.length && " No forecast saved."}
				</p>
			)}
			{rows && rows.length > 0 && (
				<div className="revisions">
					<h3>Revision history</h3>
					{rows.map((r) => (
						<div className="revision" key={r.revision}>
							<div className="between">
								<strong>{r.probability}% YES</strong>
								<small>
									#{r.revision} · {new Date(r.recorded).toLocaleString()}
								</small>
							</div>
							<small>{difference(r.probability, r.price)} at save</small>
							{r.note && <p>{r.note}</p>}
						</div>
					))}
					{oldest > 1 && (
						<button type="button" disabled={busy} onClick={more}>
							Older revisions
						</button>
					)}
				</div>
			)}
		</div>
	);
}
