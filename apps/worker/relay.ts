import { setTimeout as wait } from "node:timers/promises";
import { producer } from "../../packages/contracts/kafka";
import { tx } from "../../packages/db";
export function relay(
	send: (topic: string, key: string, value: string) => Promise<unknown>,
) {
	return tx(async (c) => {
		const { rows } = await c.query(
			"select * from outbox where not sent order by id limit 50 for update",
		);
		for (const r of rows) {
			await send(
				r.topic,
				r.market,
				JSON.stringify({
					...r.payload,
					marketId: r.market,
					command: r.id,
					timestamp: r.at,
				}),
			);
			await c.query("update outbox set sent=true where id=$1", [r.id]);
		}
		return rows.length;
	});
}
async function main() {
	const p = await producer();
	for (;;)
		try {
			if (
				!(await relay((topic, key, value) =>
					p.send({ topic, messages: [{ key, value }] }),
				))
			)
				await wait(50);
		} catch (e) {
			console.error(e);
			await wait(1000);
		}
}
if (require.main === module) main();
