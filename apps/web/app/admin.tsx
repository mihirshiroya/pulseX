import { useRef, useState } from "react";
import { ShieldCheck, ScrollText, Layers, FilePlus2 } from "lucide-react";
export type Market = {
	id: string;
	title: string;
	rule: string;
	outcome?: string;
	evidence?: string;
	drained: boolean;
	status: string;
	closes: string;
};
type Risk = {
	pairs: {
		first: string;
		second: string;
		trades: number;
		linked: boolean;
		evidence?: string;
	}[];
	outliers: string[] | null;
};
type Audit = {
	id: number;
	actor: string;
	action: string;
	at: string;
	details: Record<string, string | null>;
}[];
type Props = {
	markets: Market[];
	api: (path: string, body?: object) => Promise<unknown>;
	run: (fn: () => Promise<void>) => void;
	busy: boolean;
	refresh: () => Promise<void>;
	tell: (message: string) => void;
};
const states = ["draft", "active", "closed", "paused", "resolved"];
function actions(m: Market) {
	switch (m.status) {
		case "draft":
			return ["edit", "delete", "publish"];
		case "active":
			return ["pause", "close"];
		case "paused":
			return ["publish", "close"];
		case "closed":
			return m.drained ? ["resolve"] : [];
		default:
			return [];
	}
}
function Reports({
	api,
	run,
	busy,
	tell,
}: Pick<Props, "api" | "run" | "busy" | "tell">) {
	const [risk, setRisk] = useState<Risk>();
	const [audit, setAudit] = useState<Audit>();
	return (
		<article>
			<div className="ops">
				<button
					type="button"
					aria-pressed={!!risk}
					disabled={busy}
					onClick={() =>
						run(async () => {
							setRisk(risk ? undefined : ((await api("/admin/risk")) as Risk));
							setAudit(undefined);
						})
					}
				>
					<ShieldCheck />
					Risk alerts
				</button>
				<button
					type="button"
					aria-pressed={!!audit}
					disabled={busy}
					onClick={() =>
						run(async () => {
							setAudit(
								audit ? undefined : ((await api("/admin/audit")) as Audit),
							);
							setRisk(undefined);
						})
					}
				>
					<ScrollText />
					Audit log
				</button>
			</div>
			{risk && (
				<section className="report">
					<h3>Repeated trades</h3>
					{!risk.pairs.length && <p>No flagged pairs.</p>}
					{risk.pairs.map((p) => (
						<div className="row" key={p.first + p.second}>
							<div>
								{p.first}
								<br />
								{p.second}
							</div>
							<strong>
								{p.trades} trades · {p.linked ? "Linked" : "Unlinked"}
							</strong>
							{p.evidence}
						</div>
					))}
					<h3>Unusual activity</h3>
					<p>
						{risk.outliers === null
							? "Activity analysis unavailable."
							: risk.outliers.join(", ") || "No outliers."}
					</p>
				</section>
			)}
			{audit && (
				<section className="report">
					{!audit.length && <p>No recorded actions.</p>}
					{audit.map((a) => (
						<div key={a.id} className="row">
							<strong>
								{a.action} · {a.details.title || a.details.first}{" "}
								{a.details.second}
							</strong>
							<small>
								{new Date(a.at).toLocaleString()} · {a.actor}
							</small>
							<small>
								{[
									a.details.id,
									a.details.status,
									a.details.rule,
									a.details.closes,
									a.details.outcome,
									a.details.evidence,
								]
									.filter(Boolean)
									.join(" · ")}
							</small>
						</div>
					))}
				</section>
			)}
			<details>
				<summary>Review a linked account pair</summary>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						const form = e.currentTarget;
						const f = new FormData(form);
						run(async () => {
							await api("/admin/links", {
								...Object.fromEntries(f),
								remove: f.has("remove"),
							});
							form.reset();
							setRisk(undefined);
							setAudit(undefined);
							tell("Review saved");
						});
					}}
				>
					<div className="pair">
						{["first", "second"].map((name, i) => (
							<label key={name}>
								Account {i + 1}
								<input name={name} required placeholder="Account UUID" />
							</label>
						))}
					</div>
					<label>
						Evidence
						<input name="evidence" maxLength={500} required />
					</label>
					<div className="between">
						<label>
							<input type="checkbox" name="remove" /> Remove link
						</label>
						<button type="submit" className="primary" disabled={busy}>
							Save review
						</button>
					</div>
				</form>
			</details>
		</article>
	);
}
export function Admin({ markets, api, run, busy, refresh, tell }: Props) {
	const [query, search] = useState("");
	const [limit, show] = useState(10);
	const [draft, edit] = useState<Market>();
	const [pending, request] = useState<{ id: string; action: string }>();
	const editor = useRef<HTMLFormElement>(null);
	const list = markets
		.filter((m) =>
			(m.title + " " + m.status)
				.toLowerCase()
				.includes(query.trim().toLowerCase()),
		)
		.sort((a, b) => states.indexOf(a.status) - states.indexOf(b.status));
	function apply(id: string, action: string, body: object = {}) {
		run(async () => {
			await api("/admin/markets/" + id + "/" + action, body);
			request(undefined);
			if (id === draft?.id) edit(undefined);
			await refresh();
			tell("Market updated");
		});
	}
	return (
		<div className="admin">
			<Reports {...{ api, run, busy, tell }} />
			<div className="management">
				<form
					className="panel"
					key={draft?.id || "new"}
					ref={editor}
					onSubmit={(e) => {
						e.preventDefault();
						const form = e.currentTarget;
						const f = Object.fromEntries(new FormData(form));
						run(async () => {
							await api(
								draft
									? "/admin/markets/" + draft.id + "/edit"
									: "/admin/markets",
								{ ...f, closes: new Date(f.closes + "Z").toISOString() },
							);
							form.reset();
							edit(undefined);
							search("");
							await refresh();
							tell("Draft saved");
						});
					}}
				>
					<h2>
						<FilePlus2 />
						{draft ? "Edit draft" : "New market"}
					</h2>
					<label>
						Question
						<input
							name="title"
							required
							minLength={4}
							maxLength={160}
							defaultValue={draft?.title}
							placeholder="What will happen?"
						/>
					</label>
					<label>
						Resolution rule
						<input
							name="rule"
							required
							minLength={4}
							maxLength={500}
							defaultValue={draft?.rule}
							placeholder="How will the result be verified?"
						/>
					</label>
					<label>
						Close time (UTC)
						<input
							name="closes"
							required
							type="datetime-local"
							defaultValue={draft?.closes.slice(0, 16)}
						/>
					</label>
					<button type="submit" className="primary" disabled={busy}>
						{draft ? "Save draft" : "Create draft"}
					</button>
					{draft && (
						<button type="button" onClick={() => edit(undefined)}>
							Cancel edit
						</button>
					)}
				</form>
				<article>
					<h2>
						<Layers />
						Manage markets
					</h2>
					<input
						aria-label="Filter markets"
						type="search"
						placeholder="Search by question or status"
						value={query}
						onChange={(e) => {
							search(e.target.value);
							show(10);
						}}
					/>
					{!list.length && <p>No matching markets.</p>}
					{list.slice(0, limit).map((m) => (
						<div className="row" key={m.id}>
							<div>
								<strong>{m.title}</strong>
								<small>
									{m.status} · {new Date(m.closes).toLocaleString()}
								</small>
							</div>
							{pending?.id === m.id && actions(m).includes(pending.action) ? (
								<form
									onSubmit={(e) => {
										e.preventDefault();
										apply(
											m.id,
											pending.action,
											Object.fromEntries(new FormData(e.currentTarget)),
										);
									}}
								>
									{pending.action === "resolve" && (
										<>
											<p>{m.rule}</p>
											<label>
												Outcome
												<select required name="outcome" defaultValue="">
													<option value="" disabled>
														Select outcome
													</option>
													<option>YES</option>
													<option>NO</option>
													<option>VOID</option>
												</select>
											</label>
											<label>
												Evidence
												<input required name="evidence" />
											</label>
										</>
									)}
									<div className="ops">
										<button type="button" onClick={() => request(undefined)}>
											Cancel
										</button>
										<button type="submit" className="primary" disabled={busy}>
											Confirm {pending.action}
										</button>
									</div>
								</form>
							) : (
								<div className="ops">
									{actions(m).map((action) => (
										<button
											type="button"
											disabled={busy}
											key={action}
											onClick={() => {
												if (action === "edit") {
													edit(m);
													requestAnimationFrame(() =>
														editor.current?.querySelector("input")?.focus(),
													);
													return;
												}
												if (["delete", "close", "resolve"].includes(action))
													request({ id: m.id, action });
												else apply(m.id, action);
											}}
										>
											{action}
										</button>
									))}
								</div>
							)}
						</div>
					))}
					{list.length > limit && (
						<button type="button" onClick={() => show(limit + 10)}>
							Show more ({list.length - limit})
						</button>
					)}
				</article>
			</div>
		</div>
	);
}
