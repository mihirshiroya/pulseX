import type { PoolClient } from "pg";
import { consume } from "../../packages/contracts/kafka";
import { postTransaction, tx } from "../../packages/db";
import type { Event } from "../engine/book";
export function settle(e: Event & { marketId: string }) {
	const market = e.marketId,
		escrow = "escrow:" + market;
	return tx(async (c) => {
		if (
			!(
				await c.query(
					"insert into processed values($1,$2) on conflict do nothing",
					[market, e.seq],
				)
			).rowCount
		)
			return;
		if (
			e.seq > 1 &&
			!(
				await c.query("select 1 from processed where market=$1 and seq=$2", [
					market,
					e.seq - 1,
				])
			).rowCount
		)
			throw Error("sequence gap");
		if (e.type === "CLOSED") {
			await c.query("update markets set drained=true where id=$1", [market]);
			return;
		}
		const trade = e.type === "TRADE";
		const orders = (
			await c.query(
				"select * from orders where market=$1 and id=any($2) for update",
				[market, trade ? [e.maker, e.taker] : [e.orderId]],
			)
		).rows;
		if (orders.length !== (trade ? 2 : 1)) throw Error("unknown order");
		for (const o of orders) {
			const n = trade ? Number(e.qty) : o.qty - o.filled;
			const price =
				o.outcome === "YES" ? Number(e.yesPrice) : 100 - Number(e.yesPrice);
			const hold = "hold:" + o.id;
			if (e.type === "RESTED") {
				await c.query("update orders set status='open' where id=$1", [o.id]);
				continue;
			}
			if (o.action === "BUY") {
				const refund = n * (o.price - (trade ? price : 0));
				if (refund) await postTransaction(c, hold, o.userid, refund, "release");
				if (trade) {
					const seller = orders.find((r) => r.action === "SELL");
					await postTransaction(
						c,
						hold,
						seller?.userid || escrow,
						n * price,
						String(e.kind),
					);
					await c.query(
						"insert into positions(userid,market,outcome,qty) values($1,$2,$3,$4) on conflict(userid,market,outcome) do update set qty=positions.qty+$4",
						[o.userid, market, o.outcome, n],
					);
				}
			} else {
				if (
					!(
						await c.query(
							"update positions set reserved=reserved-$4,qty=qty-$5 where userid=$1 and market=$2 and outcome=$3",
							[o.userid, market, o.outcome, n, trade ? n : 0],
						)
					).rowCount
				)
					throw Error("missing shares");
				if (e.kind === "BURN")
					await postTransaction(c, escrow, o.userid, n * price, "burn");
			}
			await c.query(
				"update orders set filled=filled+$2,status=case when $2=0 then 'cancelled' when filled+$2=qty then 'filled' else 'open' end where id=$1",
				[o.id, trade ? n : 0],
			);
		}
		if (trade)
			await c.query(
				"insert into trades(market,seq,kind,price,qty,maker,taker) values($1,$2,$3,$4,$5,$6,$7)",
				[market, e.seq, e.kind, e.yesPrice, e.qty, e.maker, e.taker],
			);
	});
}
export async function resolve(
	c: PoolClient,
	market: string,
	outcome: string,
	evidence: string,
) {
	if (
		!["YES", "NO", "VOID"].includes(outcome) ||
		typeof evidence !== "string" ||
		!evidence.trim()
	)
		throw Error();
	const m = (
		await c.query("select * from markets where id=$1 for update", [market])
	).rows[0];
	if (m.outcome === outcome) return m;
	if (m.status !== "closed" || !m.drained) throw Error();
	for (const p of (
		await c.query("select * from positions where market=$1 and qty>0", [market])
	).rows) {
		const value = outcome === "VOID" ? 50 : p.outcome === outcome ? 100 : 0;
		if (value)
			await postTransaction(
				c,
				"escrow:" + market,
				p.userid,
				p.qty * value,
				"resolution",
			);
	}
	await c.query("update positions set qty=0 where market=$1", [market]);
	return (
		await c.query(
			"update markets set outcome=$2,evidence=$3,status=$4 where id=$1 returning *",
			[
				market,
				outcome,
				evidence,
				outcome === "VOID" ? "cancelled" : "resolved",
			],
		)
	).rows[0];
}
if (require.main === module)
	consume<Parameters<typeof settle>[0]>("engine.events", async (items) => {
		for (const { event } of items) await settle(event);
	});
