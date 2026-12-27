import { tx } from "../../packages/db";
// Close and append the command together. Manual closes contend on the same row.
export function closeExpired() {
	return tx(async (c) => {
		const { rows } =
			await c.query(`update markets set status='closed' where id in (
select id from markets where status in ('active','paused') and closes<=now()
order by closes limit 50 for update skip locked) returning id`);
		for (const { id } of rows) {
			await c.query(
				"insert into outbox(market,topic,payload) values($1,'order.commands',$2)",
				[id, { type: "CloseMarket" }],
			);
			await c.query(
				"insert into audit(actor,action,details) values('scheduler','close',$1)",
				[{ id }],
			);
		}
		return rows.length;
	});
}
