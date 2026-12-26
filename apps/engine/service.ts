import { instrument, record } from "../../packages/contracts/metrics";
import { consume } from "../../packages/contracts/kafka";
import { tx } from "../../packages/db";
import { Book, type Order } from "./book";
type Command = { marketId: string; command: number; timestamp: string } & (
	| ({ type: "PlaceOrder" } & Order)
	| { type: "CancelOrder"; id: string; userId: string }
	| { type: "CloseMarket" }
);
export function execute(cmd: Command, offset: string) {
	const { marketId, command, timestamp } = cmd;
	return tx(async (c) => {
		await c.query("select pg_advisory_xact_lock(hashtext($1))", [marketId]);
		const state = (
			await c.query("select state from snapshots where market=$1", [marketId])
		).rows[0]?.state;
		if (state && BigInt(offset) <= BigInt(state.offset)) return [];
		const book = state ? Book.restore(state) : new Book();
		const closed = state?.closed || false;
		const start = performance.now();
		const events = closed
			? []
			: cmd.type === "PlaceOrder"
				? book.place(cmd)
				: cmd.type === "CancelOrder"
					? book.cancel(cmd.id, cmd.userId)
					: book.close();
		const correlation = cmd.type === "PlaceOrder" ? cmd.id : String(command);
		record("pulse_match_ms", performance.now() - start, correlation);
		for (const e of events)
			await c.query(
				"insert into outbox(market,topic,payload) values($1,'engine.events',$2)",
				[marketId, { ...e, marketId, correlation, timestamp }],
			);
		await c.query(
			"insert into snapshots values($1,$2) on conflict(market) do update set state=excluded.state",
			[
				marketId,
				{
					...book.snapshot(),
					offset,
					closed: closed || cmd.type === "CloseMarket",
				},
			],
		);
		return events;
	});
}
if (require.main === module) instrument(9465);
if (require.main === module) consume("order.commands", execute);
