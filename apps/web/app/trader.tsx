import { useState } from "react";
import {
	ArrowUpRight,
	Eye,
	EyeOff,
	Medal,
	History,
	ArrowDownLeft,
	LogOut,
	Wallet,
	Layers,
	Bell,
	Ticket,
} from "lucide-react";
import { Scenarios } from "./scenarios";
import { GoogleLogin } from "./google";
export type WalletData = {
	id: string;
	balance: string;
	positions: {
		market: string;
		outcome: string;
		qty: number;
		reserved?: number;
	}[];
	orders: {
		id: string;
		market: string;
		action: string;
		status: string;
		outcome: string;
		price: number;
		qty: number;
		filled: number;
	}[];
};

export type User = { token: string; email: string; role: string };
import { report, download, reasonLabel, type Entry } from "./history";
export type { Entry };
export type Stats = {
	top: { user: string; total: number }[];
	me?: { realized: number; unrealized: number };
	watches: { market: string; title: string; target: number; price: number }[];
};
function tone(n: number) {
	return n > 0 ? "yes" : n < 0 ? "no" : "";
}
function signed(n: number, decimals = 0) {
	return n.toLocaleString("en-US", {
		signDisplay: "exceptZero",
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
	});
}
export function Account({
	busy,
	authenticate,
}: {
	busy: boolean;
	authenticate: (action: string, body: object) => void;
}) {
	const [reveal, toggle] = useState(false);
	return (
		<article className="account">
			<div className="welcome">
				<div className="orbitMark" aria-hidden="true">
					<i />
					<i />
					<i />
					<i />
					<i />
					<i />
					<div />
				</div>
				<h2>
					Start with <span>10,000</span>
					<br />
					virtual credits.
				</h2>
				<p>
					Practice trading on live simulated markets. Credits have no cash
					value.
				</p>
			</div>
			<div className="login">
				<h2>Join PulseX</h2>
				<p>Enter your details to create an account or sign in.</p>
				<GoogleLogin
					accept={(credential) => authenticate("google", { credential })}
				/>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						const values = Object.fromEntries(new FormData(e.currentTarget));
						const action = (e.nativeEvent as SubmitEvent).submitter?.id;
						authenticate(action === "register" ? "register" : "login", values);
					}}
				>
					<label>
						Email
						<input
							required
							type="email"
							name="email"
							autoComplete="email"
							placeholder="email"
						/>
					</label>
					<label>
						Password
						<div className="password">
							<input
								required
								type={reveal ? "text" : "password"}
								minLength={10}
								autoComplete="current-password"
								name="password"
								placeholder="password"
							/>
							<button
								type="button"
								aria-label={reveal ? "Hide password" : "Show password"}
								onClick={() => toggle(!reveal)}
							>
								{reveal ? <EyeOff size={18} /> : <Eye size={18} />}
							</button>
						</div>
						<small>Use at least 10 characters</small>
					</label>
					<button
						disabled={busy}
						type="submit"
						id="register"
						className="primary"
					>
						Create account
						<ArrowUpRight size={16} />
					</button>
					<button disabled={busy} type="submit" id="login">
						Sign in
					</button>
				</form>
			</div>
		</article>
	);
}
type Props = {
	page: string;
	wallet?: WalletData;
	ledger: Entry[];
	stats?: Stats;
	busy: boolean;
	markets: { id: string; title: string }[];
	user: User;
	navigate: (page: string) => void;
	signOut: () => void;
	openMarket: (id: string) => void;
	removeAlert: (id: string) => void;
	cancel: (id: string) => void;
};
export function TraderViews({
	page,
	wallet,
	ledger,
	stats,
	busy,
	markets,
	user,
	navigate,
	signOut,
	openMarket,
	removeAlert,
	cancel,
}: Props) {
	const [scenario, view] = useState(false);
	const [direction, choose] = useState("All");
	const [query, search] = useState("");
	const [scope, filter] = useState("All");
	const { entries, credits, debits, net } = report(ledger, query, direction);
	const orders = wallet?.orders ?? [];
	const working = (o: WalletData["orders"][number]) =>
		o.status === "pending" || o.status === "open";
	const count = orders.filter(working).length;
	const visible = orders.filter(
		(o) => scope === "All" || working(o) === (scope === "Working"),
	);
	const titleFor = (id: string) =>
		markets.find((m) => m.id === id)?.title ?? "Market";
	return page === "Leaderboard" ? (
		<article className="board">
			<div className="banner">
				<div>
					<h2>Trader rankings</h2>
					<p>Top 20 by profit and loss in virtual credits</p>
				</div>
				<div className="cup">
					<span className="art" />
				</div>
			</div>
			<div className="tableLine head">
				<span>Rank</span>
				<span>Trader ID</span>
				<span>Profit & loss</span>
			</div>
			{!stats?.top.length && (
				<p className="empty">Rankings appear when traders hold positions.</p>
			)}
			{stats?.top.map((r, i) => (
				<div className="tableLine" key={r.user}>
					<b className={"rank rank" + i}>
						{i < 3 ? <Medal size={20} /> : null}
						{i + 1}
					</b>
					<span className="trader">
						<span className="avatar">{r.user.slice(0, 2)}</span>
						{r.user}
						{wallet?.id?.startsWith(r.user) ? " (you)" : ""}
					</span>
					<b className={tone(r.total)}>{signed(r.total)} cr</b>
				</div>
			))}
		</article>
	) : page === "History" ? (
		<>
			<div className="between sectionTitle">
				<p>Latest 100 wallet entries</p>
				<div className="seg">
					{["All", "Credits", "Debits"].map((s) => (
						<button
							key={s}
							type="button"
							aria-pressed={direction === s}
							onClick={() => choose(s)}
						>
							{s}
						</button>
					))}
				</div>
			</div>
			<div className="toolstrip statement">
				<input
					type="search"
					aria-label="Search wallet"
					value={query}
					onChange={(e) => search(e.target.value)}
					placeholder="Reason or transaction ID"
				/>
				<button
					type="button"
					disabled={!entries.length}
					onClick={() => download(entries)}
				>
					Export CSV ({entries.length})
				</button>
			</div>
			<div className="totals">
				<div>
					Credits<b className="yes">{signed(credits)} cr</b>
				</div>
				<div>
					Debits<b className="no">{signed(-debits)} cr</b>
				</div>
				<div>
					Net change<b>{signed(net)} cr</b>
				</div>
			</div>
			<article className="ledger">
				{!entries.length && (
					<div className="empty">
						<History />
						No matching entries
					</div>
				)}
				{entries.map((l) => (
					<div key={l.tx} className="row">
						<span className="trader">
							<span className={"avatar " + tone(+l.amount)}>
								{+l.amount > 0 ? (
									<ArrowDownLeft size={19} />
								) : (
									<ArrowUpRight size={19} />
								)}
							</span>
							<span>
								<strong>{reasonLabel(l.reason)}</strong>
								<small>{l.at ? new Date(l.at).toLocaleString() : ""}</small>
							</span>
						</span>
						<b className={tone(+l.amount)}>{signed(+l.amount)} cr</b>
					</div>
				))}
			</article>
		</>
	) : (
		<>
			<div className="between profile">
				<span className="trader">
					<span className="avatar">{user.email.substring(0, 2)}</span>
					{user.email}
				</span>
				<button type="button" onClick={signOut}>
					<LogOut size={16} />
					Sign out
				</button>
			</div>
			<div className="seg portfolioMode">
				<button
					type="button"
					aria-pressed={!scenario}
					onClick={() => view(false)}
				>
					Overview
				</button>
				<button
					type="button"
					aria-pressed={scenario}
					onClick={() => view(true)}
				>
					Payout scenarios
				</button>
			</div>
			{scenario ? (
				wallet ? (
					<Scenarios
						key={wallet.id}
						positions={wallet.positions}
						titleFor={titleFor}
						openMarket={openMarket}
						explore={() => navigate("Markets")}
					/>
				) : (
					<p role="status">Loading positions…</p>
				)
			) : (
				<>
					<article className="metrics">
						<div className="metric">
							<small>
								<Wallet size={16} />
								Available balance
							</small>
							<b>
								{Number(wallet?.balance ?? 0).toLocaleString("en-US")}{" "}
								<em>cr</em>
							</b>
						</div>
						{[
							["Realized P&L", stats?.me?.realized ?? 0],
							["Unrealized P&L", stats?.me?.unrealized ?? 0],
						].map(([label, value]) => (
							<div className="metric" key={label}>
								<small>{label}</small>
								<b className={tone(+value)}>
									{signed(+value, 2)} <em>cr</em>
								</b>
							</div>
						))}
					</article>
					<div className="holdings">
						<article>
							<h3>
								<Layers size={18} />
								Positions
							</h3>
							{wallet && !wallet.positions.length && (
								<p>Your filled purchases will appear here.</p>
							)}
							{wallet?.positions.map((p) => (
								<div className="row" key={p.market + p.outcome}>
									<button
										className="revisit"
										type="button"
										onClick={() => openMarket(p.market)}
									>
										{titleFor(p.market)}
										<ArrowUpRight size={14} />
									</button>
									<b className={p.outcome === "YES" ? "yes" : "no"}>
										{p.qty} {p.outcome}
									</b>
								</div>
							))}
						</article>
						<article>
							<h3>
								<Bell size={18} />
								Price alerts
							</h3>
							{!stats?.watches.length && (
								<p>Use the bell on a market to set a price target.</p>
							)}
							{stats?.watches.map((w) => (
								<div className="row" key={w.market}>
									<button
										className="revisit"
										type="button"
										onClick={() => openMarket(w.market)}
									>
										{w.title}
										<ArrowUpRight size={14} />
									</button>
									<b>YES ≥ {w.target} cr</b>
									<button
										type="button"
										disabled={busy}
										aria-label={"Remove alert for " + w.title}
										onClick={() => removeAlert(w.market)}
									>
										Remove
									</button>
								</div>
							))}
						</article>
					</div>
					<article className="orders">
						<h3>
							<Ticket size={18} />
							Orders
						</h3>
						<div className="toolstrip">
							<select
								value={scope}
								onChange={(e) => filter(e.target.value)}
								aria-label="Filter orders"
							>
								<option value="All">All ({orders.length})</option>
								<option value="Working">Working ({count})</option>
								<option value="Finished">
									Finished ({orders.length - count})
								</option>
							</select>
							<small>Up to 100 orders · Working first</small>
						</div>
						{orders.length > 0 && !visible.length && <p>No matching orders</p>}
						{wallet && !wallet.orders.length && (
							<div className="empty">
								No orders yet
								<button type="button" onClick={() => navigate("Markets")}>
									Explore markets
								</button>
							</div>
						)}
						{visible.map((o) => (
							<div className="row" key={o.id}>
								<div>
									<button
										className="revisit"
										type="button"
										onClick={() => openMarket(o.market)}
									>
										{titleFor(o.market)}
										<ArrowUpRight size={14} />
									</button>
									<small>
										{o.action} {o.outcome} @ {o.price} cr
									</small>
								</div>
								<span className={o.status === "filled" ? "yes" : "orderState"}>
									{o.filled}/{o.qty} · {o.status}
								</span>
								{o.status === "open" && (
									<button
										type="button"
										disabled={busy}
										onClick={() => cancel(o.id)}
									>
										Cancel
									</button>
								)}
							</div>
						))}
					</article>
				</>
			)}
		</>
	);
}
