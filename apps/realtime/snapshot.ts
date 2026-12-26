import { pool } from "../../packages/db";
// All fields come from one MVCC snapshot, even when settling concurrently.
export async function snapshots(ids: string[]) {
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
 select price,qty,seq,at,kind,taker as correlation from trades where market=m.id order by seq desc limit 150
 ) t) as trades
 from unnest($1::text[]) m(id)`,
			[ids],
		)
	).rows;
}
export async function snapshot(id: string) {
	return (await snapshots([id]))[0];
}
