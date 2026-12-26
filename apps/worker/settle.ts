import type { PoolClient } from "pg";
import { consume } from "../../packages/contracts/kafka";
import { postTransaction, pool } from "../../packages/db";
import type { Event } from "../engine/book";
type Result = Event & { marketId: string };
export async function settleBatch(events: Result[]) {
	await pool.query("select settle_events($1)", [JSON.stringify(events)]);
}
export function settle(event: Result) {
	return settleBatch([event]);
}
export async function resolve(
	c: PoolClient,
	market: string,
	outcome: string,
	evidence: string,
) {
	if (
		!["YES", "NO", "VOID"].includes(outcome) ||
		typeof evidence !== "string" ||
		!evidence.trim()
	)
		throw Error();
	const m = (
		await c.query("select * from markets where id=$1 for update", [market])
	).rows[0];
	if (m.outcome === outcome) return m;
	if (m.status !== "closed" || !m.drained) throw Error();
	for (const p of (
		await c.query("select * from positions where market=$1 and qty>0", [market])
	).rows) {
		const value = outcome === "VOID" ? 50 : p.outcome === outcome ? 100 : 0;
		if (value)
			await postTransaction(
				c,
				"escrow:" + market,
				p.userid,
				p.qty * value,
				"resolution",
			);
	}
	await c.query("update positions set qty=0 where market=$1", [market]);
	return (
		await c.query(
			"update markets set outcome=$2,evidence=$3,status=$4 where id=$1 returning *",
			[
				market,
				outcome,
				evidence,
				outcome === "VOID" ? "cancelled" : "resolved",
			],
		)
	).rows[0];
}
if (require.main === module)
	consume<Result>("engine.events", (items) =>
		settleBatch(items.map((i) => i.event)),
	);
