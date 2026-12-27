import { instrument, record } from "../../packages/contracts/metrics";
import Redis from "ioredis";
import { Server } from "socket.io";
export async function gateway(port: number, channel = "pulse") {
	const io = new Server(port, {
		cors: { origin: process.env.ORIGIN || "http://localhost:3000" },
	});
	const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379");
	await redis.subscribe(channel);
	const reported = new Map<string, number>();
	redis.on("message", (_, msg) => {
		const { room, data } = JSON.parse(msg);
		const previous = reported.get(room);
		if (data?.trades?.length) {
			// A reconnect snapshot includes historical trades. Measure deltas only.
			if (data.base !== undefined)
				for (const trade of data.trades) {
					if (previous !== undefined && trade.seq <= previous) continue;
					const now = Date.now();
					record(
						"pulse_trade_gateway_ms",
						now - Date.parse(trade.at),
						trade.correlation,
					);
					if (trade.accepted_at)
						record(
							"pulse_order_gateway_ms",
							now - Date.parse(trade.accepted_at),
							trade.correlation,
						);
				}
			reported.set(room, Math.max(previous ?? 0, data.trades[0].seq));
		}
		io.to(room).emit(data ? "book" : "wallet", data);
	});
	io.on("connection", async (socket) => {
		socket.on("market:subscribe", (id, ack) => {
			if (typeof id !== "string" || id.length > 64) return;
			for (const room of socket.rooms)
				if (room.startsWith("market:")) socket.leave(room);
			socket.join("market:" + id);
			if (typeof ack === "function") ack();
		});
		const token = socket.handshake.auth.token;
		if (token) {
			const result = await fetch(
				(process.env.API_URL || "http://127.0.0.1:4000") + "/me/portfolio",
				{ headers: { authorization: "Bearer " + token } },
			).catch(() => null);
			if (result?.ok) socket.join("user:" + (await result.json()).id);
		}
	});
	return { io, redis };
}
if (require.main === module) {
	const meter = instrument(9466);
	gateway(Number(process.env.SOCKET_PORT || 4001)).then(({ io }) =>
		meter
			.createObservableGauge("pulse_sockets")
			.addCallback((r) => r.observe(io.engine.clientsCount)),
	);
}
