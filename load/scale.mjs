// Local-only closed environment. Register through the API and keep tokens in memory.
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import assert from "node:assert/strict";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
assert.ok(["127.0.0.1", "localhost"].includes(db.host));
const marketCount = Number(process.env.LOAD_MARKETS || 100);
assert.ok(
	Number.isInteger(marketCount) && marketCount >= 1 && marketCount <= 5000,
);
const seconds = Number(process.env.SECONDS_LOAD || 10),
	orders = 500 * seconds;
assert.ok(Number.isInteger(seconds) && seconds > 0 && seconds <= 60);
const users = [],
	markets = [],
	sockets = [],
	delivery = [],
	latencies = [],
	delay = [],
	codes = {};
const run = crypto.randomUUID();
const base = "http://127.0.0.1:4000";
const headers = { "content-type": "application/json" };
const accountCount = 2 * Math.ceil(orders / 360);
let connected = 0,
	ack = 0,
	lowest = 5000,
	measuring = false,
	updates = 0;
function p95(values) {
	return values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
}
async function signup() {
	while (users.length < accountCount) {
		const r = await fetch(base + "/auth/register", {
			method: "POST",
			headers,
			body: JSON.stringify({
				email: crypto.randomUUID() + "@example.org",
				password: crypto.randomUUID(),
			}),
		});
		if (r.status === 429) {
			await sleep(1000);
			continue;
		}
		assert.equal(r.status, 200);
		users.push((await r.json()).token);
	}
}
function connect(i) {
	return new Promise((resolve, reject) => {
		const socket = new WebSocket(
			"ws://127.0.0.1:4001/socket.io/?EIO=4&transport=websocket",
		);
		sockets.push(socket);
		const timeout = setTimeout(() => reject(Error("subscribe timeout")), 15000);
		socket.onclose = () => {
			connected--;
			if (measuring) lowest = Math.min(lowest, connected);
		};
		socket.onerror = () => reject(Error("socket error"));
		socket.onmessage = ({ data: m }) => {
			if (m.startsWith("0")) socket.send("40");
			else if (m === "2") socket.send("3");
			else if (m.startsWith("40"))
				socket.send(
					"421" +
						JSON.stringify(["market:subscribe", markets[i % markets.length]]),
				);
			else if (m.startsWith("431")) {
				ack++;
				connected++;
				clearTimeout(timeout);
				resolve();
			} else if (m.startsWith('42["book"')) {
				updates++;
				if (i < markets.length) {
					const data = JSON.parse(m.slice(2))[1];
					for (const t of data.trades)
						delivery.push(Date.now() - Date.parse(t.at));
				}
			}
		};
	});
}
function submit(i) {
	const start = performance.now();
	return new Promise((resolve, reject) => {
		const req = http.request(
			base + "/orders",
			{
				method: "POST",
				headers: {
					...headers,
					authorization: "Bearer " + users[i % users.length],
					"Idempotency-Key": run + "-" + i,
				},
			},
			(res) => {
				res.resume();
				res.on("end", () => {
					codes[res.statusCode] = (codes[res.statusCode] || 0) + 1;
					if (res.statusCode === 200) latencies.push(performance.now() - start);
					resolve();
				});
			},
		);
		req.on("error", reject);
		req.setTimeout(30000, () => req.destroy(Error("timeout")));
		req.end(
			JSON.stringify({
				action: "BUY",
				outcome: i % 2 ? "NO" : "YES",
				price: 50,
				qty: 1,
				tif: "GTC",
				market: markets[Math.floor(i / 2) % markets.length],
			}),
		);
	});
}
try {
	await signup();
	console.log("registered", users.length);
	const result = await db.query(
		"insert into markets(title,rule,closes,status) select 'Load '||i,$1,now()+interval '15 minutes','active' from generate_series(1,$2) i returning id",
		[run, marketCount],
	);
	markets.push(...result.rows.map((r) => r.id));
	for (let i = 0; i < 5000; i += 100)
		await Promise.all(Array.from({ length: 100 }, (_, k) => connect(i + k)));
	assert.equal(connected, 5000);
	console.log("subscribed", ack);
	const requests = [];
	measuring = true;
	const start = performance.now();
	for (let i = 0; i < orders; i++) {
		const slot = start + i * 2;
		const wait = slot - performance.now();
		if (wait > 0) await sleep(wait);
		delay.push(performance.now() - slot);
		requests.push(submit(i));
	}
	const issued = performance.now() - start;
	await Promise.all(requests);
	const elapsed = performance.now() - start;
	console.log(
		JSON.stringify({
			seconds,
			ack,
			lowest,
			orders,
			issued,
			elapsed,
			codes,
			p95: p95(latencies),
			p95ScheduleDelay: p95(delay),
		}),
	);
	let totals;
	for (let i = 0; i < 120; i++) {
		totals = (
			await db.query(
				"select count(*)::int as accepted,count(*) filter(where status=$2)::int as filled from orders where market=any($1)",
				[markets, "filled"],
			)
		).rows[0];
		if (totals.filled === orders) break;
		await sleep(500);
	}
	await sleep(1000);
	measuring = false;
	const trades = (
		await db.query(
			"select count(*)::int as n from trades where market=any($1)",
			[markets],
		)
	).rows[0].n;
	console.log(
		JSON.stringify({
			totals,
			trades,
			connected,
			lowest,
			updates,
			deliverySamples: delivery.length,
			tradeToSocketP95: p95(delivery),
		}),
	);
	assert.equal(lowest, 5000);
	assert.equal(trades, orders / 2);
	assert.equal(totals.filled, orders);
	assert.equal(latencies.length, orders);
	assert.ok(p95(latencies) < 100, "order latency target missed");
} finally {
	for (const s of sockets) s.close();
	await db.query(
		"update markets set status='paused' where rule=$1 and status='active'",
		[run],
	);
	await db.end();
}
