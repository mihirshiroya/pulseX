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
type Accepted = z.infer<typeof schema> & {
	id: string;
	userid: string;
	key: string;
	status: string;
	filled: number;
};
type Pending = {
	input: z.infer<typeof schema> & { uid: string; key: string };
	resolve: (order: Accepted) => void;
	reject: (error: unknown) => void;
};
const waiting: Pending[] = [];
let flushing = false;
async function flush() {
	if (flushing) return;
	flushing = true;
	try {
		while (waiting.length) {
			const batch = waiting.splice(0, 64);
			try {
				const { rows } = await pool.query({
					name: "admit-v1",
					text: "select admit_batch($1) as result",
					values: [JSON.stringify(batch.map((item) => item.input))],
				});
				if (rows.length !== batch.length) throw Error("missing result");
				batch.forEach(({ resolve, reject }, i) => {
					const r = rows[i].result;
					if (r.error) reject(Error(r.error));
					else resolve(r);
				});
			} catch (e) {
				for (const item of batch) item.reject(e);
			}
		}
	} finally {
		flushing = false;
	}
}
const keySchema = z.string().min(1).max(100);
export async function place(uid: string, key: string, input: unknown) {
	const order = schema.parse(input);
	keySchema.parse(key);
	return new Promise<Accepted>((resolve, reject) => {
		waiting.push({ input: { uid, key, ...order }, resolve, reject });
		if (!flushing && waiting.length === 1) setTimeout(flush, 8);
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
