"use client";
import { GoogleLogin } from "./google";
import { useEffect, useState } from "react";
import {
	Activity,
	ArrowUpRight,
	Wallet,
	Trophy,
	ChartNoAxesCombined,
	Rocket,
	Layers,
	History,
	BriefcaseBusiness,
	ShieldCheck,
	ChartCandlestick,
	Search,
	SlidersHorizontal,
	ChevronDown,
	Clock3,
	BookOpen,
	Bell,
	Info,
	Ticket,
	TrendingUp,
	TrendingDown,
	Minus,
	Plus,
	X,
	type LucideIcon,
} from "lucide-react";
import { PriceChart } from "./chart";
const icons: Record<string, LucideIcon> = {
	Markets: ChartCandlestick,
	Portfolio: BriefcaseBusiness,
	History,
	Leaderboard: Trophy,
	Admin: ShieldCheck,
};
function identity(title: string): [string, string, LucideIcon] {
	if (/cup|sports|league|tournament/i.test(title))
		return ["Sports", "cup", Trophy];
	if (/index|btc|bitcoin|stock|price/i.test(title))
		return ["Finance", "index", ChartNoAxesCombined];
	if (/mission|space|launch|orbit/i.test(title))
		return ["Space", "launch", Rocket];
	return ["Event", "event", Activity];
}
function date(value: string, year = false) {
	return new Date(value).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		...(year ? { year: "numeric" } : {}),
	});
}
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
	const [watch, watching] = useState(false),
		[action, setAction] = useState("BUY"),
		[busy, setBusy] = useState(false);
	function navigate(next: string) {
		show(!user && next !== "Markets" ? "Account" : next);
		tell("");
		window.scrollTo(0, 0);
	}
	useEffect(() => {
		if (
			page === "Markets" &&
			filtered.length &&
			!filtered.some((m) => m.id === id)
		)
			select(filtered[0].id);
	}, [page, filtered, id]);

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
		watching(false);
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
				.map((c) => ({ price: c.close, at: c.minute }))
		: data.trades.slice().reverse();
	const last = data.trades[0]?.price;
	const field = (name: string) => (
		<input
			required
			name={name}
			placeholder={name}
			type={name === "password" ? "password" : "text"}
		/>
	);
	async function run(fn: () => Promise<void>) {
		if (busy) return;
		setBusy(true);
		tell("");
		try {
			await fn();
		} catch (e) {
			tell(String(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<div className="curtain" aria-hidden="true" />
			<header>
				<div className="wrap navBar">
					<button
						type="button"
						className="brand"
						onClick={() => navigate("Markets")}
						aria-label="PulseX home"
					>
						<svg aria-hidden="true" viewBox="0 0 40 40">
							{[0, 60, 120, 180, 240, 300].map((angle) => (
								<path
									key={angle}
									transform={`rotate(${angle} 20 20)`}
									d="M20 2c6 0 7 9 1 16C12 13 14 3 20 2Z"
								/>
							))}
						</svg>
						Pulse<span>X</span>
					</button>
					<nav aria-label="Main">
						{[
							"Markets",
							"Portfolio",
							"History",
							"Leaderboard",
							...(user?.role === "admin" ? ["Admin"] : []),
						].map((name) => {
							const Icon = icons[name];
							return (
								<button
									type="button"
									key={name}
									aria-current={page === name ? "page" : undefined}
									onClick={() => navigate(name)}
								>
									<Icon size={17} />
									{name}
								</button>
							);
						})}
					</nav>
					<button
						type="button"
						className="primary sign"
						onClick={() => navigate(user ? "Portfolio" : "Account")}
					>
						{wallet ? (
							<>
								<Wallet size={17} />
								{Number(wallet.balance).toLocaleString("en-US")} cr
							</>
						) : (
							<>
								Sign in <ArrowUpRight size={17} />
							</>
						)}
					</button>
				</div>
			</header>
			<main className="wrap">
				<div className="pageTitle">
					<div className="heading">
						<h1>{page}</h1>
						<small className={online ? "live" : "offline"}>
							<i />
							{online ? "Live" : "Connecting"} · Simulated activity
						</small>
					</div>
					{page === "Markets" && (
						<div className="filters">
							<label className="search">
								<Search size={18} />
								<input
									type="search"
									aria-label="Search markets"
									placeholder="Search markets"
									value={query}
									onChange={(e) => {
										search(e.target.value);
										more(12);
									}}
								/>
							</label>
							<label className="filter">
								<SlidersHorizontal size={16} />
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
												{v[0].toUpperCase() + v.slice(1)}
											</option>
										),
									)}
								</select>
								<ChevronDown size={16} />
							</label>
						</div>
					)}
				</div>
				{msg && (
					<button
						type="button"
						aria-live="polite"
						className="notice"
						onClick={() => tell("")}
					>
						{msg}
						<X size={16} />
					</button>
				)}
				{stats?.watches
					.filter((w) => w.price >= w.target)
					.map((w) => (
						<p key={w.market}>
							<Bell size={14} /> {w.title} reached {w.target} cr
						</p>
					))}
				{page === "Markets" ? (
					<>
						<section className="tiles" aria-label="Market selection">
							{filtered.slice(0, limitRows).map((m) => {
								const [category, art, Icon] = identity(m.title);
								return (
									<button
										type="button"
										key={m.id}
										className={"tile " + art}
										aria-pressed={m.id === id}
										onClick={() => {
											select(m.id);
											tell("");
											watching(false);
											setBrief(undefined);
										}}
									>
										<span className="category">
											<Icon size={15} />
											{category}
										</span>
										<b>{m.title}</b>
										<span className="closing">
											<Clock3 size={13} />
											{m.status === "active"
												? "Closes " + date(m.closes)
												: m.status}
										</span>
										<span aria-hidden="true" className="art" />
									</button>
								);
							})}
						</section>
						{filtered.length === 0 && (
							<div className="panel empty">
								No matching markets
								<button
									type="button"
									onClick={() => {
										statusFilter("");
										search("");
									}}
								>
									Show all markets
								</button>
							</div>
						)}
						{filtered.length > limitRows && (
							<button
								type="button"
								className="more"
								onClick={() => more(limitRows + 12)}
							>
								Show more
							</button>
						)}
						{market && filtered.some((m) => m.id === id) && (
							<div className="workspace">
								<article className="panel pricePanel">
									<div className="between">
										<div className="meta">
											<span className="state">{market.status}</span>
											<span>Closes {date(market.closes, true)}</span>
										</div>
										<div className="actions">
											<button
												type="button"
												title="Market summary"
												aria-label="Market summary"
												aria-expanded={brief?.id === id}
												onClick={() =>
													run(async () =>
														setBrief(
															brief?.id === id
																? undefined
																: {
																		...(await api(
																			"/markets/" + id + "/summary",
																		)),
																		id,
																	},
														),
													)
												}
											>
												<BookOpen size={17} />
											</button>
											<button
												type="button"
												title="Watch price"
												aria-label="Watch price"
												aria-expanded={watch}
												onClick={() =>
													user ? watching(!watch) : navigate("Account")
												}
											>
												<Bell size={17} />
											</button>
										</div>
									</div>
									<h2>{market.title}</h2>
									{brief?.id === id && (
										<section className="brief">
											<strong>
												{brief.mode === "model"
													? "AI summary"
													: "Stored market facts"}
											</strong>
											<p>{brief.summary}</p>
											<ol>
												{brief.sources.map((s) => (
													<li key={s}>{s}</li>
												))}
											</ol>
										</section>
									)}
									{watch && (
										<form
											className="watch"
											onSubmit={(e) => {
												e.preventDefault();
												const target = new FormData(e.currentTarget).get(
													"target",
												);
												run(async () => {
													await api("/me/watch", {
														market: id,
														target: target ? Number(target) : null,
													});
													await sync();
													watching(false);
													tell(target ? "Price alert saved" : "Alert removed");
												});
											}}
										>
											<label>
												YES target in credits
												<input
													type="number"
													name="target"
													min={1}
													max={99}
													defaultValue={
														stats?.watches.find((w) => w.market === id)?.target
													}
													placeholder="Leave blank to remove"
												/>
											</label>
											<button type="submit">Save alert</button>
										</form>
									)}
									<div className="between priceRow">
										<div className="quote">
											{last === undefined ? "—" : last + "%"}
											<span>YES probability</span>
										</div>
										<div className="seg">
											<button
												type="button"
												aria-pressed={!minute}
												onClick={() => setMinute(false)}
											>
												Live
											</button>
											<button
												type="button"
												aria-pressed={minute}
												onClick={() => setMinute(true)}
											>
												1-minute closes
											</button>
										</div>
									</div>
									<PriceChart points={points} />
									{minute && (
										<p>
											Volume ·{" "}
											{candles
												.reduce((sum, c) => sum + Number(c.volume), 0)
												.toLocaleString()}{" "}
											shares
										</p>
									)}
									<div className="rule">
										<Info size={16} />
										<div>
											{market.rule}
											{market.outcome && (
												<p>
													Outcome {market.outcome} · {market.evidence}
												</p>
											)}
										</div>
									</div>
								</article>
								<article className="panel ticket">
									<div className="between">
										<h3>
											<Ticket size={19} /> Order ticket
										</h3>
										<span className="limitTag">Limit order</span>
									</div>
									<form
										onSubmit={(e) => {
											e.preventDefault();
											if (!user) {
												navigate("Account");
												return;
											}
											const values = Object.fromEntries(
												new FormData(e.currentTarget),
											);
											run(async () => {
												await api("/orders", {
													...values,
													action,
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
										<div className="seg deal">
											{["BUY", "SELL"].map((a) => (
												<button
													key={a}
													type="button"
													aria-pressed={a === action}
													onClick={() => setAction(a)}
												>
													{a === "BUY" ? "Buy" : "Sell"}
												</button>
											))}
										</div>
										<div className="split outcomes">
											{["YES", "NO"].map((s) => (
												<button
													type="button"
													key={s}
													aria-pressed={s === side}
													className={s.toLowerCase()}
													onClick={() => pick(s)}
												>
													{s === "YES" ? (
														<TrendingUp size={18} />
													) : (
														<TrendingDown size={18} />
													)}
													<span>{s}</span>
												</button>
											))}
										</div>
										<div className="split">
											{(
												[
													["Limit price", price, limit, 99],
													["Shares", qty, size, 1000],
												] as const
											).map(([name, value, change, max]) => (
												<div key={name} className="stepper">
													<label htmlFor={"step-" + max}>{name}</label>
													<div>
														<button
															type="button"
															aria-label={"Decrease " + name}
															disabled={value <= 1}
															onClick={() => change(value - 1)}
														>
															<Minus size={14} />
														</button>
														<input
															id={"step-" + max}
															required
															type="number"
															min={1}
															max={max}
															value={value || ""}
															onChange={(e) => change(+e.target.value)}
														/>
														<button
															type="button"
															aria-label={"Increase " + name}
															disabled={value >= max}
															onClick={() => change(value + 1)}
														>
															<Plus size={14} />
														</button>
													</div>
												</div>
											))}
										</div>
										<label className="duration">
											Time in force
											<select name="tif">
												<option value="GTC">Good till cancelled</option>
												<option value="IOC">Immediate or cancel</option>
												<option value="FOK">Fill or kill</option>
											</select>
										</label>
										<div className="between value">
											Order value<b>{(price * qty).toLocaleString()} cr</b>
										</div>
										<button
											type="submit"
											className="primary"
											disabled={market.status !== "active" || busy}
										>
											{user ? "Place order" : "Sign in to trade"}{" "}
											<ArrowUpRight size={17} />
										</button>
									</form>
									<small>
										<ShieldCheck size={14} />
										Virtual credits only · No cash value
									</small>
								</article>
								<section className="split depth">
									<article className="panel">
										<h3>
											<Layers size={18} /> Order book
										</h3>
										<div className="split book">
											{[true, false].map((bid) => (
												<div className="scroll" key={String(bid)}>
													<strong className={bid ? "yes" : "no"}>
														{bid ? "Bids" : "Asks"}
													</strong>
													{!data.book.some((r) => r.bid === bid) && (
														<p>No orders</p>
													)}
													{data.book
														.filter((r) => r.bid === bid)
														.sort((a, b) =>
															bid ? b.price - a.price : a.price - b.price,
														)
														.map((r) => (
															<div className="row" key={r.price}>
																<span className={bid ? "yes" : "no"}>
																	{r.price} cr
																</span>
																<span>
																	{r.qty} {r.qty === 1 ? "share" : "shares"}
																</span>
															</div>
														))}
												</div>
											))}
										</div>
									</article>
									<article className="panel">
										<h3>
											<Activity size={18} /> Latest trades
										</h3>
										{!data.trades.length && <p>No trades yet</p>}
										{data.trades.slice(0, 6).map((t) => (
											<div
												className="row"
												key={t.seq}
												data-execution={t.at}
												data-seq={t.seq}
											>
												<span>
													{t.kind} · {t.qty}
												</span>
												<b>{t.price} cr</b>
											</div>
										))}
									</article>
								</section>
							</div>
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
							<button type="submit" id="register" className="primary">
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
