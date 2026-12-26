import { rebuild } from "../api/analytics";
import Redis from "ioredis";
import { pool } from "../../packages/db";
import { snapshot } from "./snapshot";
async function main() {
	const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
		maxRetriesPerRequest: 1,
	});
	setInterval(() => rebuild(redis).catch(console.error), 15000);
	const listener = await pool.connect();
	const dirty = new Set<string>();
	listener.on("notification", (e) => {
		if (e.payload) dirty.add(e.payload);
	});
	await listener.query("listen pulse");
	let busy = false;
	setInterval(async () => {
		if (busy) return;
		busy = true;
		try {
			for (const room of [...dirty]) {
				dirty.delete(room);
				try {
					const data = room.startsWith("market:")
						? await snapshot(room.slice(7))
						: null;
					if (data) await redis.set(room, JSON.stringify(data), "EX", 300);
					await redis.publish("pulse", JSON.stringify({ room, data }));
				} catch (error) {
					dirty.add(room);
					console.error(error);
					break;
				}
			}
		} finally {
			busy = false;
		}
	}, 100);
}
main();
