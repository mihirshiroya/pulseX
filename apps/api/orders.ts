import { record } from "../../packages/contracts/metrics";
import type { Express, RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { pool } from "../../packages/db";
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
	return pool
		.query({
			name: "accept-order-v1",
			text: "select * from accept_order($1,$2,$3,$4,$5,$6,$7,$8)",
			values: [
				userId,
				key,
				o.market,
				o.action,
				o.outcome,
				o.price,
				o.qty,
				o.tif,
			],
		})
		.then((r) => r.rows[0]);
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
