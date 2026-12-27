import type { Express } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { pool } from "../../packages/db";
import { windows, type Snapshot } from "../../packages/contracts/insights";

const marketId = z.string().min(1).max(128);
const query = z.strictObject({
	range: z.enum(["1h", "24h", "7d"]).default("1h"),
	anchor: z.enum(["now", "latest"]).default("latest"),
	compare: z.union([marketId, z.array(marketId).max(2)]).optional(),
});

// One snapshot across all selected markets. Slot n contains trades in
// (end - (count-n)*seconds, end - (count-n-1)*seconds]. Empty slots stay empty.
const history = `
with selected as materialized (
 select id,title from markets where id=any($1::text[]) and status<>'draft'
), cutoff as (
 select case when $4::boolean then (
 select t.at from trades t join selected s on s.id=t.market
 where t.market=($1::text[])[1] and t.at<=statement_timestamp()
 order by t.at desc limit 1) end as latest
), bounds as materialized (
 select coalesce(latest,statement_timestamp()) as ending,latest is not null as anchored from cutoff
)
select s.id,s.title,b.anchored,
 to_char(b.ending at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as ending,
 to_char(statement_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as sampled,
 coalesce((select json_agg(c order by slot) from (
 select $3::int - 1 - floor(extract(epoch from (b.ending-t.at))/$2::int)::int as slot,
 (array_agg(price order by t.at,seq))[1] as open,
 max(price) as high,min(price) as low,
 (array_agg(price order by t.at desc,seq desc))[1] as close,
 sum(qty) as volume,count(*) as trades,sum(qty::bigint*price) as value
 from trades t where t.market=s.id and t.at<=b.ending
 and t.at>b.ending-($2::int*$3::int)*interval '1 second'
 group by 1
 ) c),'[]'::json) as bars
from selected s cross join bounds b order by array_position($1::text[],s.id)`;

export function insights(api: Express) {
	api.get(
		"/markets/:id/insights",
		rateLimit({ limit: 60, windowMs: 60000 }),
		async (req, res) => {
			const { range, anchor, compare } = query.parse(req.query);
			const ids = [
				marketId.parse(req.params.id),
				...(!compare ? [] : Array.isArray(compare) ? compare : [compare]),
			];
			if (new Set(ids).size !== ids.length) {
				res.sendStatus(400);
				return;
			}
			const { seconds, count } = windows[range];
			const { rows } = await pool.query(history, [
				ids,
				seconds,
				count,
				anchor === "latest",
			]);
			if (rows.length !== ids.length) {
				res.sendStatus(404);
				return;
			}
			const snapshot: Snapshot = {
				end: rows[0].ending,
				asOf: rows[0].sampled,
				anchored: rows[0].anchored,
				seconds,
				count,
				series: rows.map(({ id, title, bars }) => ({ id, title, bars })),
			};
			res.set("Cache-Control", "no-store").json(snapshot);
		},
	);
}
