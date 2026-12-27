import { summarize } from "./summary";
import { rateLimit } from "express-rate-limit";
import type { Express } from "express";
import { z } from "zod";
import { pool, tx } from "../../packages/db";
export async function repeatedPairs() {
	return (
		await pool.query(`with pairs as (
select least(a.userid,b.userid) as first,greatest(a.userid,b.userid) as second,count(*)::int as trades
from trades t join orders a on a.id=t.maker join orders b on b.id=t.taker group by 1,2)
select p.*,l.evidence,(l.first_id is not null) as linked from pairs p
left join account_links l on l.first_id=p.first and l.second_id=p.second
where p.trades>=10 or (l.first_id is not null and p.trades>=2)
order by linked desc,trades desc,first,second limit 100`)
	).rows;
}
export function risk(api: Express) {
	api.post("/admin/links", async (req, res) => {
		const input = z
			.object({
				first: z.uuid(),
				second: z.uuid(),
				evidence: z.string().trim().min(1).max(500),
				remove: z.boolean().default(false),
			})
			.parse(req.body);
		const [first, second] = [
			input.first.toLowerCase(),
			input.second.toLowerCase(),
		].sort();
		if (first === second) throw Error("distinct accounts required");
		await tx(async (c) => {
			if (input.remove)
				await c.query(
					"delete from account_links where first_id=$1 and second_id=$2",
					[first, second],
				);
			else
				await c.query(
					"insert into account_links values($1,$2,$3) on conflict(first_id,second_id) do update set evidence=excluded.evidence",
					[first, second, input.evidence],
				);
			await c.query(
				"insert into audit(actor,action,details) values($1,$2,$3)",
				[res.locals.id, input.remove ? "unlink" : "link", input],
			);
		});
		res.json({ first, second, linked: !input.remove });
	});
	api.get("/admin/risk", async (_, res) => {
		const pairs = await repeatedPairs();
		const rows = (
			await pool.query(`with moves as (select maker,taker,abs(price-lag(price) over(partition by market order by seq)) as jump from trades),
activity as (select userid,sum(filled)::int volume,avg((status='cancelled')::int)::float ratio from orders group by userid)
select a.*,coalesce(max(m.jump),0) as jump from activity a join orders o using(userid) left join moves m on o.id in(m.maker,m.taker) group by a.userid,a.volume,a.ratio`)
		).rows;
		try {
			const r = await fetch(
				(process.env.AI_URL || "http://127.0.0.1:8000") + "/alerts",
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(rows),
					signal: AbortSignal.timeout(2500),
				},
			);
			if (!r.ok) throw Error();
			res.json({ pairs, outliers: await r.json() });
		} catch {
			res.json({ pairs, outliers: null });
		}
	});
	api.get(
		"/markets/:id/summary",
		rateLimit({ limit: 15, windowMs: 60000 }),
		async (req, res) => {
			const m = (
				await pool.query(
					"select title,rule,evidence from markets where id=$1 and status!='draft'",
					[req.params.id],
				)
			).rows[0];
			if (!m) {
				res.sendStatus(404);
				return;
			}
			const trades = (
				await pool.query(
					"select price,seq from trades where market=$1 order by seq desc limit 1",
					[req.params.id],
				)
			).rows;
			res.json(await summarize({ ...m, trade: trades[0] }));
		},
	);
}
