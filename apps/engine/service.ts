import { instrument, record } from "../../packages/contracts/metrics";
import { consume } from "../../packages/contracts/kafka";
import { tx } from "../../packages/db";
import { Book, type Order } from "./book";
type Command = { marketId: string; command: number; timestamp: string } & (
	| ({ type: "PlaceOrder" } & Order)
	| { type: "CancelOrder"; id: string; userId: string }
	| { type: "CloseMarket" }
);
import type { Delivery } from "../../packages/contracts/kafka";
import type { Event } from "./book";
export function execute(cmd: Command, offset: string) {
	return executeBatch([{ event: cmd, offset }]);
}
export function executeBatch(items: Delivery<Command>[]) {
	return tx(async (c) => {
		const markets = [...new Set(items.map((i) => i.event.marketId))].sort();
		await c.query(
			"select pg_advisory_xact_lock(hashtext(m)) from unnest($1::text[]) m order by m",
			[markets],
		);
		const states = (
			await c.query("select * from snapshots where market=any($1)", [markets])
		).rows;
		const output: Event[] = [];
		const updates = [];
		for (const marketId of markets) {
			const state = states.find((r) => r.market === marketId)?.state;
			const book = state ? Book.restore(state) : new Book();
			let closed = state?.closed ?? false,
				last = BigInt(state?.offset ?? -1);
			for (const { event: cmd, offset } of items) {
				if (cmd.marketId !== marketId || BigInt(offset) <= last) continue;
				last = BigInt(offset);
				if (closed) continue;
				const start = performance.now();
				const events =
					cmd.type === "PlaceOrder"
						? book.place(cmd)
						: cmd.type === "CancelOrder"
							? book.cancel(cmd.id, cmd.userId)
							: book.close();
				closed = cmd.type === "CloseMarket";
				const correlation =
					cmd.type === "PlaceOrder" ? cmd.id : String(cmd.command);
				record("pulse_match_ms", performance.now() - start, correlation);
				for (const e of events)
					output.push({
						...e,
						marketId,
						correlation,
						timestamp: cmd.timestamp,
					});
			}
			updates.push({
				market: marketId,
				state: { ...book.snapshot(), offset: String(last), closed },
			});
		}
		if (output.length)
			await c.query(
				"insert into outbox(market,topic,payload) select e->>'marketId','engine.events',e from jsonb_array_elements($1) e",
				[JSON.stringify(output)],
			);
		await c.query(
			"insert into snapshots select * from jsonb_to_recordset($1) as x(market text,state jsonb) on conflict(market) do update set state=excluded.state",
			[JSON.stringify(updates)],
		);
		return output;
	});
}
if (require.main === module) {
	instrument(9465);
	consume("order.commands", executeBatch);
}
