import { pool } from "../../packages/db";
// All fields come from one MVCC snapshot, even when settling concurrently.
export async function snapshots(
	ids: string[],
	previous = new Map<string, number>(),
) {
	return (
		await pool.query(
			`
 select id,coalesce((select max(seq) from processed where market=id),0) as seq,
 array(select to_jsonb(level) from (
 select case when outcome='YES' then price else 100-price end as price,
 (action='BUY')=(outcome='YES') as bid,sum(qty-filled)::int as qty
 from orders where market=m.id and status='open' group by 1,2 order by 1
 ) level) as book,
 array(select to_jsonb(t) from (
 select t.price,t.qty,t.seq,t.at,t.kind,t.taker as correlation,o.accepted_at from trades t join orders o on o.id=t.taker where t.market=m.id and t.seq>m.previous order by t.seq desc limit 150
 ) t) as trades
 from unnest($1::text[], $2::int[]) m(id,previous)`,
			[ids, ids.map((id) => previous.get(id) ?? 0)],
		)
	).rows;
}
export async function snapshot(id: string) {
	return (await snapshots([id]))[0];
}
