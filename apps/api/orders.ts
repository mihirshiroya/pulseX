import { record } from "../../packages/contracts/metrics";
import type { Express, RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { tx, postTransaction, pool } from "../../packages/db";
const schema = z.object({
	market: z.uuid(),
	action: z.enum(["BUY", "SELL"]),
	outcome: z.enum(["YES", "NO"]),
	price: z.int().min(1).max(99),
	qty: z.int().positive().max(1000),
	tif: z.enum(["GTC", "IOC", "FOK"]),
});
export function place(userId: string, key: string, input: unknown) {
	const o = schema.parse(input);
	z.string().min(1).max(100).parse(key);
	return tx(async (c) => {
		await c.query("select id from users where id=$1 for update", [userId]);
		const prev = (
			await c.query("select * from orders where userid=$1 and key=$2", [
				userId,
				key,
			])
		).rows[0];
		if (prev) {
			if (Object.entries(o).some(([k, v]) => prev[k] !== v)) throw Error();
			return prev;
		}
		if (
			!(
				await c.query(
					"select id from markets where id=$1 and status='active' and closes>clock_timestamp() for update",
					[o.market],
				)
			).rowCount
		)
			throw Error();
		const order = (
			await c.query(
				"insert into orders(userid,key,market,action,outcome,price,qty,tif) values($1,$2,$3,$4,$5,$6,$7,$8) returning *",
				[userId, key, o.market, o.action, o.outcome, o.price, o.qty, o.tif],
			)
		).rows[0];
		if (o.action === "BUY") {
			const exposure = await c.query(
				"select coalesce((select qty from positions where userid=$1 and market=$2 and outcome=$3),0)+coalesce(sum(qty-filled),0) as qty from orders where userid=$1 and market=$2 and outcome=$3 and action='BUY' and status in ('pending','open')",
				[userId, o.market, o.outcome],
			);
			if (Number(exposure.rows[0].qty) > 2000) throw Error("position cap");
		}
		if (o.action === "BUY")
			await postTransaction(
				c,
				userId,
				"hold:" + order.id,
				o.qty * o.price,
				"reserve",
			);
		else if (
			!(
				await c.query(
					"update positions set reserved=reserved+$4 where userid=$1 and market=$2 and outcome=$3 and qty-reserved>=$4",
					[userId, o.market, o.outcome, o.qty],
				)
			).rowCount
		)
			throw Error();
		await c.query(
			"insert into outbox(market,topic,payload) values($1,'order.commands',$2)",
			[o.market, { ...o, userId, id: order.id, type: "PlaceOrder" }],
		);
		return order;
	});
}
export function routes(api: Express, auth: RequestHandler) {
	api.use(
		"/orders",
		auth,
		rateLimit({
			limit: 300,
			windowMs: 60000,
			keyGenerator: (_, res) => res.locals.id,
		}),
	);
	api.post("/orders", async (req, res) => {
		const start = performance.now();
		const order = await place(
			res.locals.id,
			req.get("Idempotency-Key") || "",
			req.body,
		);
		record("pulse_intake_ms", performance.now() - start, order.id);
		res.set("X-Correlation-ID", order.id).json(order);
	});
	api.delete("/orders/:id", async (req, res) => {
		const userId = res.locals.id,
			id = req.params.id;
		const result = await pool.query(
			"insert into outbox(market,topic,payload) select market,'order.commands',$3 from orders where id=$1 and userid=$2 and status in ('pending','open')",
			[id, userId, { type: "CancelOrder", id, userId }],
		);
		res.sendStatus(result.rowCount ? 202 : 404);
	});
}
