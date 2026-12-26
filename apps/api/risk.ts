import type { Express } from "express";
import { pool } from "../../packages/db";
export function risk(api: Express) {
	api.get("/admin/risk", async (_, res) => {
		const pairs = (
			await pool.query(
				`select least(a.userid,b.userid) as first,greatest(a.userid,b.userid) as second,count(*) as trades from trades t join orders a on a.id=t.maker join orders b on b.id=t.taker group by 1,2 having count(*)>=10 order by 3 desc limit 50`,
			)
		).rows;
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
	api.get("/markets/:id/summary", async (req, res) => {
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
		res.json({
			summary:
				m.title +
				" — " +
				m.rule +
				(trades.length
					? " Latest YES execution " + trades[0].price + " credits."
					: ""),
			sources: [{ rule: m.rule, evidence: m.evidence }, ...trades],
		});
	});
}
