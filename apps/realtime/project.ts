import { rebuild } from "../api/analytics";
import Redis from "ioredis";
import { pool } from "../../packages/db";
import { snapshots } from "./snapshot";
async function main() {
	const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
		maxRetriesPerRequest: 1,
	});
	setInterval(() => rebuild(redis).catch(console.error), 15000);
	const listener = await pool.connect();
	const charts = new Map<string, unknown[]>();
	const dirty = new Set<string>(),
		last = new Map<string, number>();
	listener.on("notification", (e) => {
		if (e.payload) dirty.add(e.payload);
	});
	await listener.query("listen pulse");
	let busy = false;
	setInterval(async () => {
		if (busy || !dirty.size) return;
		busy = true;
		const rooms = [...dirty];
		dirty.clear();
		try {
			const rows = await snapshots(
				rooms.filter((r) => r.startsWith("market:")).map((r) => r.slice(7)),
				last,
			);
			const pipe = redis.pipeline();
			for (const room of rooms)
				if (room.startsWith("user:"))
					pipe.publish("pulse", JSON.stringify({ room, data: null }));
			for (const row of rows) {
				const room = "market:" + row.id,
					base = last.get(row.id);
				if (base === row.seq) continue;
				const data = { ...row, base };
				row.trades = [...data.trades, ...(charts.get(data.id) ?? [])].slice(
					0,
					150,
				);
				pipe.set(room, JSON.stringify(row), "EX", 300);
				pipe.publish("pulse", JSON.stringify({ room, data }));
			}
			const results = await pipe.exec();
			if (!results || results.some(([err]) => err))
				throw Error("projection write failed");
			for (const row of rows)
				if (last.get(row.id) !== row.seq) {
					last.set(row.id, row.seq);
					charts.set(row.id, row.trades);
				}
		} catch (error) {
			for (const room of rooms) dirty.add(room);
			console.error(error);
		} finally {
			busy = false;
		}
	}, 100);
}
main();
