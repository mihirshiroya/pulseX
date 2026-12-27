import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { pool, tx } from "../../packages/db";

const input = z.strictObject({
	previous: z.int().min(0).max(2147483646),
	probability: z.int().min(0).max(100),
	note: z.string().trim().max(500),
});

export function forecasts(api: Express, auth: RequestHandler) {
	api.use("/me/forecasts", auth, (_req, res, next) => {
		res.set("Cache-Control", "private, no-store");
		next();
	});
	api.get("/me/forecasts", async (_req, res) => {
		const { rows } = await pool.query(
			`
 select f.*,m.title,m.status,m.closes,m.outcome,m.evidence from (
   select distinct on (market) market,revision,probability,note,price,recorded
   from forecasts where userid=$1 order by market,revision desc
 ) f join markets m on m.id=f.market order by recorded desc,market`,
			[res.locals.id],
		);
		res.json(rows);
	});
	api.get("/me/forecasts/:market", async (req, res) => {
		const before = z.coerce
			.number()
			.int()
			.positive()
			.max(2147483648)
			.optional()
			.parse(req.query.before);
		const { rows } = await pool.query(
			`
 select market,revision,probability,note,price,recorded from forecasts
 where userid=$1 and market=$2 and revision < $3::bigint order by revision desc limit 20`,
			[res.locals.id, req.params.market, before ?? 2147483648],
		);
		res.json(rows);
	});
	api.post("/me/forecasts/:market", async (req, res) => {
		const { previous, probability, note } = input.parse(req.body);
		const { market } = req.params;
		const saved = await tx(async (c) => {
			// Serialize against pause/close and resolution without blocking other forecasters.
			const active = await c.query(
				"select id from markets where id=$1 and status='active' and outcome is null for share",
				[market],
			);
			if (!active.rowCount) return;
			const { rows } = await c.query(
				`
 insert into forecasts(userid,market,revision,probability,note,price)
 select $1,m.id,$3::int+1,$4,$5,
   (select price from trades where market=m.id order by seq desc limit 1)
 from markets m where m.id=$2 and m.closes>clock_timestamp()
 and $3=coalesce((select max(revision) from forecasts where userid=$1 and market=m.id),0)
 on conflict do nothing
 returning market,revision,probability,note,price,recorded`,
				[res.locals.id, market, previous, probability, note],
			);
			return rows[0];
		});
		if (!saved) {
			res.status(409).json({ error: "Market unavailable or forecast changed" });
			return;
		}
		res.status(201).json(saved);
	});
}
