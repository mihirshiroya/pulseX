import Redis from "ioredis";
import { Server } from "socket.io";
export async function gateway(port: number) {
	const io = new Server(port, {
		cors: { origin: process.env.ORIGIN || "http://localhost:3000" },
	});
	const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379");
	await redis.subscribe("pulse");
	redis.on("message", (_, msg) => {
		const { room, data } = JSON.parse(msg);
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
if (require.main === module) gateway(Number(process.env.SOCKET_PORT || 4001));
