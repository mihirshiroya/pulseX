import { tx } from "../../packages/db";
export function snapshot(id: string) {
	return tx(async (c) => {
		await c.query("set transaction isolation level repeatable read");
		const query = async (sql: string) => (await c.query(sql, [id])).rows;
		const book =
			await query(`select case when outcome='YES' then price else 100-price end as price,
(action='BUY')=(outcome='YES') as bid,sum(qty-filled)::int as qty from orders where market=$1 and status='open' group by 1,2 order by 1`);
		const trades = await query(
			"select price,qty,seq,at,kind,taker as correlation from trades where market=$1 order by seq desc limit 150",
		);
		const seq =
			(await query("select max(seq) as seq from processed where market=$1"))[0]
				.seq || 0;
		return { id, book, trades, seq };
	});
}
