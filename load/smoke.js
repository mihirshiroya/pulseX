import http from "k6/http";
import ws from "k6/ws";
import { check } from "k6";
export const options = {
	scenarios: {
		intake: { executor: "shared-iterations", vus: 5, iterations: 100 },
		sockets: {
			executor: "per-vu-iterations",
			vus: Number(__ENV.SOCKETS || 25),
			iterations: 1,
			exec: "subscribe",
		},
	},
	thresholds: {
		checks: ["rate==1"],
		"http_req_duration{route:order}": ["p(95)<100"],
	},
};
const api = "http://127.0.0.1:4000";
export function setup() {
	const market = http
		.get(api + "/markets")
		.json()
		.find((m) => m.status === "active").id;
	const id = Date.now() + "-" + Math.random();
	const user = http
		.post(
			api + "/auth/register",
			JSON.stringify({ email: id + "@example.org", password: id }),
			{ headers: { "Content-Type": "application/json" } },
		)
		.json();
	if (!user.token) throw Error("registration failed");
	return { token: user.token, market };
}
export default function ({ market, token }) {
	const r = http.post(
		api + "/orders",
		JSON.stringify({
			market,
			action: "BUY",
			outcome: "YES",
			tif: "IOC",
			price: 1,
			qty: 1,
		}),
		{
			headers: {
				Authorization: "Bearer " + token,
				"Idempotency-Key": __VU + "-" + __ITER,
				"Content-Type": "application/json",
			},
			tags: { route: "order" },
		},
	);
	check(r, { accepted: (r) => r.status === 200 });
}
export function subscribe({ market }) {
	let ack = false;
	ws.connect(
		"ws://127.0.0.1:4001/socket.io/?EIO=4&transport=websocket",
		{},
		(s) => {
			s.on("message", (m) => {
				if (m.startsWith("0")) s.send("40");
				if (m.startsWith("40"))
					s.send("421" + JSON.stringify(["market:subscribe", market]));
				if (m.startsWith("431")) ack = true;
				if (m === "2") s.send("3");
			});
			s.setTimeout(() => s.close(), 5000);
		},
	);
	check(ack, { subscribed: (a) => a });
}
