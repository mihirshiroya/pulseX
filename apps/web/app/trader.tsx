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
import { GoogleLogin } from "./google";
export type WalletData = {
	id: string;
	balance: string;
	positions: { market: string; outcome: string; qty: number }[];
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
export type Entry = { tx: string; reason: string; amount: string; at: string };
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
	cancel,
}: Props) {
	const [direction, choose] = useState("All");
	const entries = ledger.filter(
		(l) =>
			direction === "All" ||
			(direction === "Credits" ? +l.amount > 0 : +l.amount < 0),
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
								<strong>
									{l.reason === "signup" ? "Starting credits" : l.reason}
								</strong>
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
			<article className="metrics">
				<div className="metric">
					<small>
						<Wallet size={16} />
						Available balance
					</small>
					<b>
						{Number(wallet?.balance ?? 0).toLocaleString("en-US")} <em>cr</em>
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
							<span>{titleFor(p.market)}</span>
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
							<span>{w.title}</span>
							<b>YES ≥ {w.target} cr</b>
						</div>
					))}
				</article>
			</div>
			<article className="orders">
				<h3>
					<Ticket size={18} />
					Orders
				</h3>
				{wallet && !wallet.orders.length && (
					<div className="empty">
						No orders yet
						<button type="button" onClick={() => navigate("Markets")}>
							Explore markets
						</button>
					</div>
				)}
				{wallet?.orders.map((o) => (
					<div className="row" key={o.id}>
						<div>
							<strong>{titleFor(o.market)}</strong>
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
	);
}
