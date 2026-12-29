"use client";

import { useEffect, useState } from "react";
import {
	Activity,
	NotebookPen,
	Bookmark,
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
import type { Shortlist } from "../../../packages/contracts/screener";
import { Screener } from "./screener";
import { Insights } from "./insights";
import { Journal } from "./journal";
import { Forecast } from "./forecast";
import { PriceChart } from "./chart";
const icons: Record<string, LucideIcon> = {
	Markets: ChartCandlestick,
	Insights: ChartNoAxesCombined,
	Portfolio: BriefcaseBusiness,
	Journal: NotebookPen,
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
import { estimate, prices, contractPrice } from "./quote";
import { io } from "socket.io-client";
import { Admin, type Market } from "./admin";
import {
	advance,
	type Snap,
	type Delta,
} from "../../../packages/contracts/live";
import {
	Account,
	TraderViews,
	type WalletData,
	type Stats,
	type Entry,
	type User,
} from "./trader";
const blank: Snap = { id: "", seq: 0, trades: [], book: [] };
export default function Home() {
	const [markets, setMarkets] = useState<Market[]>([]),
		[id, select] = useState(""),
		[data, set] = useState(blank);
	const [user, login] = useState<User>(),
		[wallet, account] = useState<WalletData>(),
		[ledger, history] = useState<Entry[]>([]),
		[stats, statsSet] = useState<Stats>();
	const [brief, setBrief] = useState<{
		id: string;
		summary: string;
		sources: string[];
		mode: string;
	}>();
	const [query, search] = useState("");
	const [filter, statusFilter] = useState("active");
	const [limitRows, more] = useState(12);
	const [saved, setSaved] = useState<string[]>([]);
	const [onlySaved, showSaved] = useState(false);
	const [sort, changeSort] = useState("");
	useEffect(() => {
		try {
			const ids: unknown = JSON.parse(
				localStorage.getItem("pulsex.saved") ?? "[]",
			);
			if (Array.isArray(ids))
				setSaved(ids.filter((id) => typeof id === "string"));
		} catch {
			/* Browser storage is optional. */
		}
	}, []);
	function bookmark(id: string) {
		const ids = saved.includes(id)
			? saved.filter((key) => key !== id)
			: [...saved, id];
		setSaved(ids);
		try {
			localStorage.setItem("pulsex.saved", JSON.stringify(ids));
		} catch {
			tell("Storage unavailable. Changes last until reload.");
		}
	}
	const filtered = markets.filter(
		(m) =>
			(!onlySaved || saved.includes(m.id)) &&
			(!filter || m.status === filter) &&
			m.title.toLowerCase().includes(query.toLowerCase()),
	);
	if (sort === "close")
		filtered.sort((a, b) => Date.parse(a.closes) - Date.parse(b.closes));
	if (sort === "title") filtered.sort((a, b) => a.title.localeCompare(b.title));
	const [minute, setMinute] = useState(false);
	const [candles, chart] = useState<
		{ minute: string; volume: string; close: number }[]
	>([]);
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
	const [review, setReview] = useState("");
	function openMarket(key: string, reviewForecast = false) {
		const target = markets.find((m) => m.id === key);
		if (!target) {
			tell("This market is unavailable.");
			return;
		}
		showSaved(false);
		changeSort("");
		statusFilter(target.status);
		search(target.title);
		select(key);
		more(12);
		navigate("Markets");

		if (reviewForecast) setReview(key);
	}
	const [shortlist, seed] = useState<Shortlist>();
	function navigate(next: string) {
		seed(undefined);
		setReview("");

		show(
			!user && next !== "Markets" && next !== "Insights" && next !== "Screener"
				? "Account"
				: next,
		);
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
		if (response.status === 409 && path.startsWith("/me/forecasts/"))
			throw Error("forecast conflict");
		if (!response.ok)
			throw Error("Check your inputs, market status and available balance.");
		return response.status === 202 ? null : response.json();
	}
	async function refresh(signal?: AbortSignal) {
		const list: Market[] = await api(
			user?.role === "admin" ? "/admin/markets" : "/markets",
		);
		if (signal?.aborted) return;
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
		const controller = new AbortController();
		function poll() {
			Promise.all([refresh(controller.signal), sync()]).catch(() => {
				if (!controller.signal.aborted) live(false);
			});
		}
		poll();
		const timer = setInterval(poll, 10000);
		return () => {
			controller.abort();
			clearInterval(timer);
		};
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
					live(socket.connected);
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
		const updateWallet = () =>
			sync().catch(() => {
				if (active) live(false);
			});
		socket.on("connect", () => {
			live(true);
			socket.emit("market:subscribe", id, load);
			updateWallet();
		});
		socket.on("disconnect", () => live(false));
		socket.on("book", update);
		socket.on("wallet", updateWallet);
		const timer = setInterval(load, 10000);
		return () => {
			active = false;
			socket.disconnect();
			clearInterval(timer);
		};
	}, [id, token]);
	useEffect(() => {
		if (!minute || !id || page !== "Markets") return;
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
	}, [minute, id, page]);
	const points = minute
		? candles
				.slice()
				.reverse()
				.map((c) => ({ price: c.close, at: c.minute }))
		: data.trades.slice().reverse();
	const [tif, chooseTif] = useState("GTC");
	const book = data.id === id ? data.book : [];
	const quote = prices(book);
	const preview = estimate(book, action, side, price, qty, tif);
	const last = data.trades[0]?.price;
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
							"Insights",
							"Portfolio",
							"Journal",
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
							{page === "Screener"
								? "Snapshot"
								: page === "Insights"
									? "Historical"
									: online
										? "Live"
										: "Connecting"}{" "}
							· Simulated activity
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
						<div className="toolstrip">
							<button
								type="button"
								className="scanLink"
								onClick={() => navigate("Screener")}
							>
								<ChartNoAxesCombined size={16} />
								Screener
							</button>
							<button
								type="button"
								title="Bookmarks on this browser"
								aria-pressed={onlySaved}
								onClick={() => {
									showSaved(!onlySaved);
									more(12);
								}}
							>
								<Bookmark size={15} />
								Saved only
							</button>
							<span>
								{filtered.length} {filtered.length === 1 ? "market" : "markets"}
							</span>
							<select
								aria-label="Sort markets"
								value={sort}
								onChange={(e) => {
									changeSort(e.target.value);
									more(12);
								}}
							>
								<option value="">Default order</option>
								<option value="close">Closing soonest</option>
								<option value="title">Title A–Z</option>
							</select>
						</div>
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
										showSaved(false);
										changeSort("");
										more(12);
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
												aria-pressed={saved.includes(id)}
												aria-label="Save market"
												title="Save market in this browser"
												onClick={() => bookmark(id)}
											>
												<Bookmark
													size={17}
													fill={saved.includes(id) ? "currentColor" : "none"}
												/>
											</button>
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
									<Forecast
										initialOpen={review === id}
										key={market.id}
										market={market}
										last={data.id === id ? last : undefined}
										api={api}
										signIn={user ? undefined : () => navigate("Account")}
									/>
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
											<select
												name="tif"
												value={tif}
												onChange={(e) => chooseTif(e.target.value)}
											>
												<option value="GTC">Good till cancelled</option>
												<option value="IOC">Immediate or cancel</option>
												<option value="FOK">Fill or kill</option>
											</select>
										</label>
										<div className="between value">
											Order value<b>{(price * qty).toLocaleString()} cr</b>
										</div>
										{price > 0 &&
											price <= 99 &&
											Number.isInteger(price) &&
											qty > 0 &&
											qty <= 1000 &&
											Number.isInteger(qty) && (
												<div className="estimate">
													<div className="between">
														<span>Estimated fill</span>
														<b>
															{preview.fill}/{qty}
															{preview.average !== null
																? " @ " + preview.average.toFixed(2) + " cr"
																: ""}
														</b>
													</div>
													{preview.fill < qty && (
														<small>
															{tif === "FOK"
																? "Insufficient depth for fill or kill"
																: qty -
																	preview.fill +
																	(tif === "IOC"
																		? " would cancel"
																		: " could rest in the book")}
														</small>
													)}
													{action === "BUY" && (
														<details>
															<summary>Outcome preview</summary>
															<small>Full fill at your limit</small>
															<div className="between">
																Win · net gain
																<b className="yes">+{(100 - price) * qty} cr</b>
															</div>
															<div className="between">
																Loss · at risk
																<b className="no">{price * qty} cr</b>
															</div>
															<div className="between">
																Void · payout<b>{50 * qty} cr</b>
															</div>
														</details>
													)}
													<small>
														Live depth includes your orders. Fills may change.
													</small>
												</div>
											)}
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
										<p className="bookQuote">
											{quote
												? "YES spread " +
													quote.spread +
													" cr · Midpoint " +
													quote.mid +
													" cr"
												: "Waiting for both bids and asks"}
										</p>
										<small>Pick a YES level to set your {side} limit.</small>
										<div className="split book">
											{[true, false].map((bid) => (
												<div className="scroll" key={String(bid)}>
													<strong className={bid ? "yes" : "no"}>
														{bid ? "Bids" : "Asks"}
													</strong>
													{!book.some((r) => r.bid === bid) && <p>No orders</p>}
													{book
														.filter((r) => r.bid === bid)
														.sort((a, b) =>
															bid ? b.price - a.price : a.price - b.price,
														)
														.map((r) => (
															<button
																type="button"
																className="row level"
																key={r.price}
																aria-label={
																	"Set " +
																	side +
																	" limit to " +
																	contractPrice(r.price, side) +
																	" credits"
																}
																onClick={() => {
																	limit(contractPrice(r.price, side));
																	document.getElementById("step-99")?.focus();
																}}
															>
																<span className={bid ? "yes" : "no"}>
																	{r.price} cr
																</span>
																<span>
																	{r.qty} {r.qty === 1 ? "share" : "shares"}
																</span>
															</button>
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
				) : page === "Screener" ? (
					<Screener
						token={user?.token}
						{...{ openMarket, saved, bookmark }}
						back={() => navigate("Markets")}
						analyze={(s) => {
							navigate("Insights");
							seed(s);
						}}
					/>
				) : page === "Insights" ? (
					<Insights
						shortlist={shortlist}
						initial={id}
						markets={markets}
						openMarket={openMarket}
					/>
				) : !user ? (
					<Account
						busy={busy}
						authenticate={(action, body) =>
							run(async () => {
								login(await api("/auth/" + action, body));
								show("Markets");
							})
						}
					/>
				) : page === "Journal" ? (
					<Journal
						api={api}
						token={user.token}
						openMarket={(id) => openMarket(id, true)}
						explore={() => navigate("Markets")}
					/>
				) : page === "Admin" ? (
					<Admin {...{ markets, api, run, busy, refresh, tell }} />
				) : (
					<TraderViews
						openMarket={openMarket}
						removeAlert={(key) =>
							run(async () => {
								await api("/me/watch", { market: key, target: null });
								await sync();
								tell("Alert removed");
							})
						}
						{...{ page, wallet, ledger, stats, busy, markets, user, navigate }}
						signOut={() =>
							run(async () => {
								await api("/auth/logout", {});
								location.reload();
							})
						}
						cancel={(id) =>
							run(async () => {
								await api("/orders/" + id, undefined, "DELETE");
								tell("Cancellation requested");
							})
						}
					/>
				)}
			</main>
		</>
	);
}
