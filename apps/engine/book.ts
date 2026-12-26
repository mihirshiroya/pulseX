export type Order = {
	id: string;
	userId: string;
	action: "BUY" | "SELL";
	outcome: "YES" | "NO";
	price: number;
	// integer 1..99, a winning share pays 100
	qty: number;
	tif: "GTC" | "IOC" | "FOK";
};
type Resting = Order & { left: number; bid: boolean; level: number };
export type Event = { seq: number; type: string; [k: string]: unknown };
export class Book {
	get orders() {
		return [...this.open.values()];
	}
	get sequence() {
		return this.seq;
	}
	private bids: Resting[][] = Array.from({ length: 100 }, () => []);
	private asks: Resting[][] = Array.from({ length: 100 }, () => []);
	private open = new Map<string, Resting>();
	private seen = new Set<string>();
	private seq = 0;
	snapshot() {
		return { orders: this.orders, seen: [...this.seen], seq: this.seq };
	}
	static restore(state: ReturnType<Book["snapshot"]>) {
		const book = new Book();
		book.seq = state.seq;
		book.seen = new Set(state.seen);
		for (const r of state.orders) {
			book.open.set(r.id, r);
			(r.bid ? book.bids : book.asks)[r.level].push(r);
		}
		return book;
	}
	close(): Event[] {
		const events = this.orders.flatMap((r) => this.cancel(r.id, r.userId));
		events.push({ type: "CLOSED", seq: ++this.seq });
		return events;
	}
	place(o: Order): Event[] {
		if (this.seen.has(o.id)) return [];
		// duplicate delivery
		this.seen.add(o.id);
		const out: Event[] = [];
		const emit = (type: string, d: object) =>
			out.push({ seq: ++this.seq, type, ...d });
		const ok =
			Number.isInteger(o.price) &&
			o.price >= 1 &&
			o.price <= 99 &&
			Number.isInteger(o.qty) &&
			o.qty > 0;
		if (!ok) {
			emit("REJECTED", { orderId: o.id });
			return out;
		}
		// One YES book: buying NO at p is the same as selling YES at 100 - p.
		const bid = (o.action === "BUY") === (o.outcome === "YES");
		const level = o.outcome === "YES" ? o.price : 100 - o.price;
		const t: Resting = { ...o, left: o.qty, bid, level };
		if (o.tif !== "FOK" || this.fillable(t) >= t.qty) {
			while (t.left > 0) {
				const m = this.best(t);
				if (!m) break;
				if (m.userId === t.userId) break;
				// self-trade prevention
				const qty = Math.min(t.left, m.left);
				t.left -= qty;
				m.left -= qty;
				const buy = bid ? t : m,
					sell = bid ? m : t;
				const kind =
					buy.action === "BUY" && sell.action === "BUY"
						? "MINT"
						: buy.action === "SELL" && sell.action === "SELL"
							? "BURN"
							: "TRANSFER";
				emit("TRADE", {
					kind,
					yesPrice: m.level,
					qty,
					taker: t.id,
					maker: m.id,
				});
				if (m.left === 0) this.remove(m);
			}
		}
		if (t.left > 0) {
			const selfCross = this.best(t)?.userId === t.userId;
			if (o.tif === "GTC" && !selfCross) {
				(bid ? this.bids : this.asks)[level].push(t);
				this.open.set(t.id, t);
				emit("RESTED", { orderId: t.id, qty: t.left });
			} else emit("CANCELLED", { orderId: t.id, qty: t.left });
		}
		return out;
	}
	cancel(orderId: string, userId: string): Event[] {
		const r = this.open.get(orderId);
		if (!r || r.userId !== userId) return [];
		this.remove(r);
		return [{ seq: ++this.seq, type: "CANCELLED", orderId, qty: r.left }];
	}
	private best(t: Resting): Resting | undefined {
		if (t.bid) {
			for (let p = 1; p <= t.level; p++)
				if (this.asks[p].length) return this.asks[p][0];
		} else {
			for (let p = 99; p >= t.level; p--)
				if (this.bids[p].length) return this.bids[p][0];
		}
	}
	private fillable(t: Resting): number {
		let sum = 0;
		for (let i = 1; i <= 99; i++) {
			const p = t.bid ? i : 100 - i;
			if (t.bid ? p > t.level : p < t.level) break;
			for (const m of (t.bid ? this.asks : this.bids)[p]) {
				if (m.userId === t.userId) return sum;
				sum += m.left;
			}
		}
		return sum;
	}
	private remove(r: Resting) {
		const q = (r.bid ? this.bids : this.asks)[r.level];
		q.splice(q.indexOf(r), 1);
		this.open.delete(r.id);
	}
}
