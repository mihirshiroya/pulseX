import { gateway } from "../apps/realtime/server";
import { io } from "socket.io-client";
import Redis from "ioredis";
import test from "node:test";
import assert from "node:assert/strict";
test("two gateways and reconnect", { timeout: 10000 }, async (t) => {
	const pub = new Redis();
	const id = crypto.randomUUID();
	t.after(() => pub.disconnect());
	const clients = await Promise.all(
		[14901, 14902].map(async (port) => {
			const g = await gateway(port);
			const s = io("http://127.0.0.1:" + port, { transports: ["websocket"] });
			t.after(() => {
				s.disconnect();
				g.redis.disconnect();
				g.io.close();
			});
			await s.emitWithAck("market:subscribe", id);
			return s;
		}),
	);
	for (const seq of [1, 3]) {
		const received = clients.map(
			(s) => new Promise<{ seq: number }>((resolve) => s.once("book", resolve)),
		);
		await pub.publish(
			"pulse",
			JSON.stringify({ room: "market:" + id, data: { seq } }),
		);
		for (const data of await Promise.all(received)) assert.equal(data.seq, seq);
		clients[0].disconnect().connect();
		await clients[0].emitWithAck("market:subscribe", id);
	}
});
