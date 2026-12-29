import type { Express } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { pool } from "../../packages/db";
import { windows } from "../../packages/contracts/insights";
import type { Scan } from "../../packages/contracts/screener";

// One statement clock for eligibility and all 24 intervals. Only populated
// intervals receive a point, so a missing quote can never appear as zero.
const scan = `
select m.id,m.title,m.closes,statement_timestamp() as sampled,
 s.open,s.last,s.high,s.low,s.volume,s.trades,s.trend
from markets m cross join lateral (
 select (array_agg(first_price order by slot))[1] as open,
 (array_agg(price order by slot desc))[1] as last,
 max(high) as high,min(low) as low,
 coalesce(sum(volume),0)::float8 as volume,coalesce(sum(trades),0)::float8 as trades,
 coalesce(json_agg(json_build_object('slot',slot,'price',price) order by slot),'[]') as trend
 from (
  select 23-floor(extract(epoch from (statement_timestamp()-at)) / $1::int)::int as slot,
  (array_agg(price order by at,seq))[1] as first_price,
  (array_agg(price order by at desc,seq desc))[1] as price,
  max(price) as high,min(price) as low,sum(qty) as volume,count(*) as trades
  from trades where market=m.id and at<=statement_timestamp()
  and at>statement_timestamp()-24*$1::int*interval '1 second'
  group by 1
 ) buckets
) s where m.status='active' and m.closes>statement_timestamp()
order by s.volume desc,m.title,m.id`;

export function screener(api: Express) {
	api.get(
		"/markets/discovery/screen",
		rateLimit({ limit: 30, windowMs: 60000 }),
		async (req, res) => {
			const { range } = z
				.strictObject({ range: z.enum(["1h", "24h", "7d"]).default("24h") })
				.parse(req.query);
			const { seconds, count } = windows[range];
			const { rows } = await pool.query(scan, [(seconds * count) / 24]);
			const result: Scan = {
				range,
				asOf: (rows[0]?.sampled ?? new Date()).toISOString(),
				rows: rows.map(({ sampled, ...row }) => row),
			};
			res.set("Cache-Control", "no-store").json(result);
		},
	);
}
