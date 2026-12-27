import { closeExpired } from "./expiry";
import { setTimeout as wait } from "node:timers/promises";
import { producer } from "../../packages/contracts/kafka";
import { tx } from "../../packages/db";
type Message = { key: string; value: string };
export function relay(
	send: (topics: { topic: string; messages: Message[] }[]) => Promise<unknown>,
) {
	return tx(async (c) => {
		const { rows } = await c.query(
			"select * from outbox where not sent order by id limit 256 for update",
		);
		if (!rows.length) return 0;
		const groups = new Map<string, Message[]>();
		for (const r of rows) {
			const messages = groups.get(r.topic) ?? [];
			messages.push({
				key: r.market,
				value: JSON.stringify({
					timestamp: r.at,
					...r.payload,
					marketId: r.market,
					command: r.id,
				}),
			});
			groups.set(r.topic, messages);
		}
		await send([...groups].map(([topic, messages]) => ({ topic, messages })));
		await c.query("update outbox set sent=true where id=any($1)", [
			rows.map((r) => r.id),
		]);
		return rows.length;
	});
}
async function main() {
	const p = await producer();
	setInterval(() => closeExpired().catch(console.error), 1000);
	for (;;)
		try {
			if (!(await relay((topicMessages) => p.sendBatch({ topicMessages }))))
				await wait(10);
		} catch (e) {
			console.error(e);
			await wait(1000);
		}
}
if (require.main === module) main();
