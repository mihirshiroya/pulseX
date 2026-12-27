"use client";
import { GoogleLogin } from "./google";
import { useEffect, useState } from "react";
import {
	Activity,
	ArrowUpRight,
	ChevronRight,
	Radio,
	Wallet,
	Orbit,
	Trophy,
	ChartNoAxesCombined,
} from "lucide-react";
import { io } from "socket.io-client";
type Market = {
	id: string;
	title: string;
	rule: string;
	outcome?: string;
	evidence?: string;
	drained: boolean;
	status: string;
	closes: string;
};
import {
	advance,
	type Snap,
	type Delta,
} from "../../../packages/contracts/live";
type WalletData = {
	balance: string;
	positions: { market: string; outcome: string; qty: number }[];
	orders: {
		id: string;
		status: string;
		outcome: string;
		price: number;
		qty: number;
		filled: number;
	}[];
};
const blank: Snap = { id: "", seq: 0, trades: [], book: [] };
export default function Home() {
	const [markets, setMarkets] = useState<Market[]>([]),
		[id, select] = useState(""),
		[data, set] = useState(blank);
	const [user, login] = useState<{
			token: string;
			email: string;
			role: string;
		}>(),
		[wallet, account] = useState<WalletData>(),
		[ledger, history] = useState<
			{ tx: string; reason: string; amount: string }[]
		>([]);
	const [stats, statsSet] = useState<{
		top: { user: string; total: number }[];
		me?: { realized: number; unrealized: number };
		watches: { market: string; title: string; target: number; price: number }[];
	}>();
	const [brief, setBrief] = useState<{
		id: string;
		summary: string;
		sources: string[];
		mode: string;
	}>();
	const [draft, edit] = useState<Market>();
	const [query, search] = useState("");
	const [filter, statusFilter] = useState("active");
	const [limitRows, more] = useState(12);
	const filtered = markets.filter(
		(m) =>
			(!filter || m.status === filter) &&
			m.title.toLowerCase().includes(query.toLowerCase()),
	);
	const [minute, setMinute] = useState(false);
	const [candles, chart] = useState<
		{ minute: string; volume: string; close: number }[]
	>([]);
	const [report, display] = useState("");
	const [page, show] = useState("Markets"),
		[msg, tell] = useState(""),
		[side, pick] = useState("YES"),
		[price, limit] = useState(50),
		[qty, size] = useState(1),
		[online, live] = useState(false);
	const market = markets.find((m) => m.id === id);
	const token = user?.token;
	async function api(
		path: string,
		body?: object,
		method = body ? "POST" : "GET",
	) {
		const response = await fetch(path, {
			method,
			headers: {
				authorization: "Bearer " + token,
				"Content-Type": "application/json",
				"Idempotency-Key": crypto.randomUUID(),
			},
			body: body ? JSON.stringify(body) : undefined,
		});
		if (!response.ok)
			throw Error("Check your inputs, market status and available balance.");
		return response.status === 202 ? null : response.json();
	}
	async function refresh() {
		const list: Market[] = await api(
			user?.role === "admin" ? "/admin/markets" : "/markets",
		);
		setMarkets(list);
		select((current) => current || list[0]?.id || "");
	}
	async function sync() {
		if (token) statsSet(await api("/me/stats"));
		if (token) {
			account(await api("/me/portfolio"));
			history(await api("/me/ledger"));
		}
	}
	useEffect(() => {
		function rotate() {
			api("/auth/refresh", {})
				.then(login)
				.catch(() => {});
		}
		rotate();
		const timer = setInterval(rotate, 480000);
		return () => clearInterval(timer);
	}, []);
	useEffect(() => {
		refresh();
		sync();
		const timer = setInterval(() => {
			refresh();
			sync();
		}, 10000);
		return () => clearInterval(timer);
	}, [token]);
	useEffect(() => {
		set(blank);
		if (!id) return;
		const socket = io({
			path: "/stream",
			addTrailingSlash: false,
			auth: { token },
			transports: ["websocket"],
		});
		let active = true;
		let current = blank,
			loading = false;
		const pending: Delta[] = [];
		function update(d: Delta) {
			if (!active || d.id !== id) return;
			if (loading) {
				pending.push(d);
				return;
			}
			const next = advance(current, d);
			if (!next) {
				load();
				return;
			}
			current = next;
			set(next);
		}
		async function load() {
			if (loading || !active) return;
			loading = true;
			try {
				const fresh = await api("/markets/" + id + "/snapshot");
				if (active && fresh.seq >= current.seq) {
					current = fresh;
					set(current);
				}
			} catch {
				live(false);
			} finally {
				loading = false;
				for (const d of pending.splice(0)) update(d);
			}
		}
		load();
		socket.on("connect", () => {
			live(true);
			socket.emit("market:subscribe", id, load);
			sync();
		});
		socket.on("disconnect", () => live(false));
		socket.on("book", update);
		socket.on("wallet", sync);
		const timer = setInterval(load, 10000);
		return () => {
			active = false;
			socket.disconnect();
			clearInterval(timer);
		};
	}, [id, token]);
	useEffect(() => {
		if (!minute || !id) return;
		let active = true;
		chart([]);
		const update = () =>
			api("/markets/" + id + "/candles")
				.then((rows) => {
					if (active) chart(rows);
				})
				.catch(() => {});
		update();
		const timer = setInterval(update, 3000);
		return () => {
			active = false;
			clearInterval(timer);
		};
	}, [minute, id]);
	const points = minute
		? candles
				.slice()
				.reverse()
				.map((c) => ({ price: c.close }))
		: data.trades.slice().reverse();
	const last = data.trades[0]?.price;
	const line = points
		.map((p, i) =>
			[(i * 600) / Math.max(1, points.length - 1), 200 - p.price * 2].join(","),
		)
		.join(" ");
	const field = (name: string) => (
		<input
			required
			name={name}
			placeholder={name}
			type={name === "password" ? "password" : "text"}
		/>
	);
	async function run(fn: () => Promise<void>) {
		tell("");
		try {
			await fn();
		} catch (e) {
			tell(String(e));
		}
	}
	return (
		<>
			<header>
				<div className="wrap bar">
					<strong>
						<Activity />
						Pulse<span>X</span>
					</strong>
					<nav>
						{[
							"Markets",
							"Portfolio",
							"History",
							"Leaderboard",
							...(user?.role === "admin" ? ["Admin"] : []),
						].map((p) => (
							<button
								type="button"
								key={p}
								className={page === p ? "selected" : ""}
								onClick={() => show(p)}
							>
								{p}
							</button>
						))}
					</nav>
					<button
						type="button"
						className="mint"
						onClick={() => show(user ? "Portfolio" : "Account")}
					>
						<Wallet size={16} />
						{wallet
							? Number(wallet.balance).toLocaleString() + " cr"
							: "Sign in"}
					</button>
				</div>
			</header>
			<main className="wrap">
				<div className="bar">
					<h1>{page}</h1>
					<small>
						<Radio size={15} /> {online ? "Live" : "Connecting"} · Simulated
						activity
					</small>
				</div>
				{msg && (
					<button type="button" className="notice" onClick={() => tell("")}>
						{msg} ×
					</button>
				)}
				{stats?.watches
					.filter((w) => w.price >= w.target)
					.map((w) => (
						<p key={w.market}>
							Alert · {w.title} reached {w.target} cr
						</p>
					))}
				{page === "Markets" ? (
					<>
						<div className="split">
							<input
								aria-label="Search markets"
								type="search"
								placeholder="Search markets"
								value={query}
								onChange={(e) => {
									search(e.target.value);
									more(12);
								}}
							/>
							<select
								aria-label="Market state"
								value={filter}
								onChange={(e) => {
									statusFilter(e.target.value);
									more(12);
								}}
							>
								<option value="">All markets</option>
								{["active", "paused", "closed", "resolved", "cancelled"].map(
									(v) => (
										<option key={v} value={v}>
											{v}
										</option>
									),
								)}
							</select>
						</div>
						<p>{filtered.length} matching markets</p>
						<section className="tiles">
							{filtered.slice(0, limitRows).map((m, i) => {
								const Icon = [Trophy, ChartNoAxesCombined, Orbit][i % 3];
								return (
									<button
										type="button"
										className={id === m.id ? "tile current" : "tile"}
										key={m.id}
										onClick={() => {
											select(m.id);
											tell("");
										}}
									>
										<Icon />
										<b>{m.title}</b>
										<ChevronRight size={16} />
									</button>
								);
							})}
						</section>
						{filtered.length > limitRows && (
							<button type="button" onClick={() => more(limitRows + 12)}>
								Show more
							</button>
						)}
						{market ? (
							<div className="grid">
								<section>
									<article>
										<small>
											{market.status.toUpperCase()} · CLOSES{" "}
											{new Date(market.closes).toLocaleDateString()}
										</small>
										<h2>{market.title}</h2>
										<div className="quote">
											{last ?? "—"}% <small>YES probability</small>
										</div>
										<button type="button" onClick={() => setMinute(!minute)}>
											{minute ? "Show executions" : "1-minute closes"}
										</button>
										{minute && (
											<p>
												Volume in the displayed minutes ·{" "}
												{candles.reduce((sum, c) => sum + Number(c.volume), 0)}{" "}
												shares
											</p>
										)}
										<svg viewBox="0 0 640 210" role="img">
											<title>Recent YES execution prices</title>
											<defs>
												<linearGradient id="fade" x2="0" y2="1">
													<stop stopColor="#51e5b1" stopOpacity=".35" />
													<stop
														offset="1"
														stopColor="#51e5b1"
														stopOpacity="0"
													/>
												</linearGradient>
											</defs>
											{[0, 25, 50, 75, 100].map((n) => (
												<g key={n}>
													<path
														d={"M0 " + (200 - n * 2) + "h600"}
														stroke="#303943"
														strokeDasharray="4"
													/>
													<text
														x="609"
														y={205 - n * 2}
														fontSize="12"
														fill="#84939e"
													>
														{n}%
													</text>
												</g>
											))}
											{points.length > 1 && (
												<>
													<polygon
														points={"0,200 " + line + " 600,200"}
														fill="url(#fade)"
													/>
													<polyline
														points={line}
														stroke="#51e5b1"
														strokeWidth="3"
														fill="none"
													/>
												</>
											)}
										</svg>
										<p>{market.rule}</p>
										{market.outcome && (
											<p>
												Outcome {market.outcome} · {market.evidence}
											</p>
										)}
										<button
											type="button"
											onClick={() =>
												run(async () =>
													setBrief({
														...(await api("/markets/" + id + "/summary")),
														id,
													}),
												)
											}
										>
											Market summary
										</button>
										{brief?.id === id && (
											<section>
												<small>
													{brief.mode === "model"
														? "AI summary"
														: "Stored market facts"}
												</small>
												<p>{brief.summary}</p>
												<ol>
													{brief.sources.map((s) => (
														<li key={s}>{s}</li>
													))}
												</ol>
											</section>
										)}
										{user && (
											<button
												type="button"
												onClick={() =>
													run(async () => {
														const value = prompt(
															"YES target 1–99, blank to remove",
														);
														if (value !== null) {
															await api("/me/watch", {
																market: id,
																target: value ? Number(value) : null,
															});
															await sync();
														}
													})
												}
											>
												Watch price
											</button>
										)}
									</article>
									<div className="split">
										<article>
											<h3>Order book</h3>
											{data.book
												.slice()
												.sort((a, b) => b.price - a.price)
												.map((r) => (
													<div className="row" key={String(r.bid) + r.price}>
														<span className={r.bid ? "yes" : "no"}>
															{r.bid ? "Bid" : "Ask"} · {r.price} cr
														</span>
														{r.qty} shares
													</div>
												))}
										</article>
										<article>
											<h3>Latest trades</h3>
											{data.trades.slice(0, 6).map((t) => (
												<div
													className="row"
													key={t.seq}
													data-execution={t.at}
													data-seq={t.seq}
												>
													{t.kind} · {t.qty}
													<span>{t.price} cr</span>
												</div>
											))}
										</article>
									</div>
								</section>
								<article>
									<h3>Order ticket</h3>
									<form
										onSubmit={(e) => {
											e.preventDefault();
											if (!user) {
												show("Account");
												return;
											}
											const values = Object.fromEntries(
												new FormData(e.currentTarget),
											);
											run(async () => {
												await api("/orders", {
													...values,
													market: id,
													price,
													qty,
													outcome: side,
												});
												tell("Order submitted");
												await sync();
											});
										}}
									>
										<div className="split">
											{["YES", "NO"].map((s) => (
												<button
													type="button"
													key={s}
													className={side === s ? s.toLowerCase() : ""}
													onClick={() => pick(s)}
												>
													{s}
												</button>
											))}
										</div>
										<label>
											Action
											<select name="action">
												<option>BUY</option>
												<option>SELL</option>
											</select>
										</label>
										<label>
											Limit price
											<input
												required
												type="number"
												min="1"
												max="99"
												value={price}
												onChange={(e) => limit(+e.target.value)}
											/>
										</label>
										<label>
											Shares
											<input
												required
												type="number"
												min="1"
												max="1000"
												value={qty}
												onChange={(e) => size(+e.target.value)}
											/>
										</label>
										<label>
											Time in force
											<select name="tif">
												<option>GTC</option>
												<option>IOC</option>
												<option>FOK</option>
											</select>
										</label>
										<div className="row">
											Order value<b>{price * qty} cr</b>
										</div>
										<button
											type="submit"
											disabled={market.status !== "active"}
											className="mint"
										>
											{user ? "Place order" : "Sign in to trade"}
											<ArrowUpRight size={18} />
										</button>
									</form>
									<p>Virtual credits only · No cash value</p>
								</article>
							</div>
						) : (
							<article>No published markets yet.</article>
						)}
					</>
				) : !user ? (
					<article className="compact">
						<h2>Join PulseX</h2>
						<GoogleLogin
							accept={(credential) =>
								run(async () => {
									login(await api("/auth/google", { credential }));
									show("Markets");
								})
							}
						/>
						<p>Start with 10,000 virtual credits.</p>
						<form
							onSubmit={(e) => {
								e.preventDefault();
								const values = Object.fromEntries(
									new FormData(e.currentTarget),
								);
								const action = (e.nativeEvent as SubmitEvent).submitter?.id;
								run(async () => {
									login(await api("/auth/" + action, values));
									show("Markets");
								});
							}}
						>
							{field("email")}
							{field("password")}
							<small>Use at least 10 characters</small>
							<button type="submit" id="register" className="mint">
								Create account
							</button>
							<button type="submit" id="login">
								Sign in
							</button>
						</form>
					</article>
				) : page === "Leaderboard" ? (
					<article>
						<h3>Profit and loss · credits</h3>
						{stats?.top.map((r) => (
							<div className="row" key={r.user}>
								{r.user}
								<b>{r.total}</b>
							</div>
						))}
					</article>
				) : page === "History" ? (
					<article>
						{ledger.map((l) => (
							<div key={l.tx} className="row">
								{l.reason}
								<b>{l.amount} cr</b>
							</div>
						))}
					</article>
				) : page === "Admin" ? (
					<article>
						<button
							type="button"
							onClick={() =>
								run(async () =>
									display(JSON.stringify(await api("/admin/risk"), null, 2)),
								)
							}
						>
							Risk alerts
						</button>
						<button
							type="button"
							onClick={() =>
								run(async () =>
									display(JSON.stringify(await api("/admin/audit"), null, 2)),
								)
							}
						>
							Audit log
						</button>
						<pre style={{ overflow: "auto" }}>{report}</pre>
						<details>
							<summary>Review a linked account pair</summary>
							<form
								onSubmit={(e) => {
									e.preventDefault();
									const values = new FormData(e.currentTarget);
									run(async () => {
										const result = await api("/admin/links", {
											...Object.fromEntries(values),
											remove: values.has("remove"),
										});
										display(JSON.stringify(result, null, 2));
									});
								}}
							>
								{field("first")}
								{field("second")}
								{field("evidence")}
								<label>
									Remove link
									<input type="checkbox" name="remove" />
								</label>
								<button type="submit">Save review</button>
							</form>
						</details>
						<form
							key={draft?.id || "new"}
							onSubmit={(e) => {
								e.preventDefault();
								const f = Object.fromEntries(new FormData(e.currentTarget));
								run(async () => {
									await api(
										draft
											? "/admin/markets/" + draft.id + "/edit"
											: "/admin/markets",
										{
											...f,
											closes: new Date(String(f.closes) + "Z").toISOString(),
										},
									);
									edit(undefined);
									await refresh();
								});
							}}
						>
							<label>
								Question
								<input required name="title" defaultValue={draft?.title} />
							</label>
							<label>
								Resolution rule
								<input required name="rule" defaultValue={draft?.rule} />
							</label>
							<label>
								Close time (UTC)
								<input
									required
									type="datetime-local"
									name="closes"
									defaultValue={draft?.closes.slice(0, 16)}
								/>
							</label>
							<button type="submit">
								{draft ? "Save draft" : "Create draft"}
							</button>
							{draft && (
								<button type="button" onClick={() => edit(undefined)}>
									Cancel edit
								</button>
							)}
						</form>
						{markets.map((m) => (
							<div className="row" key={m.id}>
								{m.title} · {m.status}
								{(m.status === "draft"
									? ["edit", "delete", "publish"]
									: m.status === "active"
										? ["pause", "close"]
										: m.status === "paused"
											? ["publish", "close"]
											: m.status === "closed" && m.drained
												? ["resolve"]
												: []
								).map((a) => (
									<button
										type="button"
										key={a}
										onClick={() =>
											run(async () => {
												if (a === "edit") {
													edit(m);
													return;
												}
												if (a === "delete" && !confirm("Delete this draft?"))
													return;
												if (draft?.id === m.id) edit(undefined);
												await api(
													"/admin/markets/" + m.id + "/" + a,
													a === "resolve"
														? {
																outcome: prompt("YES, NO or VOID"),
																evidence: prompt("Evidence"),
															}
														: {},
												);
												await refresh();
											})
										}
									>
										{a}
									</button>
								))}
							</div>
						))}
					</article>
				) : (
					<article>
						<h2>{user.email}</h2>
						<button
							type="button"
							onClick={() =>
								run(async () => {
									await api("/auth/logout", {});
									location.reload();
								})
							}
						>
							Sign out
						</button>
						<p>
							Realized {stats?.me?.realized.toFixed(2) ?? 0} · Unrealized{" "}
							{stats?.me?.unrealized.toFixed(2) ?? 0}
						</p>
						{stats?.watches.map((w) => (
							<p key={w.market}>
								{w.title} · target {w.target}
							</p>
						))}
						<h3>Positions</h3>
						{wallet?.positions.map((p) => (
							<div className="row" key={p.market + p.outcome}>
								{markets.find((m) => m.id === p.market)?.title}
								<b>
									{p.qty} {p.outcome}
								</b>
							</div>
						))}
						<h3>Orders</h3>
						{wallet?.orders.map((o) => (
							<div key={o.id} className="row">
								{o.outcome} @ {o.price} · {o.filled}/{o.qty} · {o.status}
								{o.status === "open" && (
									<button
										type="button"
										onClick={() =>
											run(async () => {
												await api("/orders/" + o.id, undefined, "DELETE");
											})
										}
									>
										Cancel
									</button>
								)}
							</div>
						))}
					</article>
				)}
			</main>
		</>
	);
}
