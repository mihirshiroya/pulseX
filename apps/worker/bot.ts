import { pool } from "../../packages/db";
import { setTimeout as wait } from "node:timers/promises";
const url = process.env.API_URL || "http://127.0.0.1:4000";
async function post(path: string, body: object, token = "") {
	const r = await fetch(url + path, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"Idempotency-Key": crypto.randomUUID(),
			authorization: "Bearer " + token,
		},
		body: JSON.stringify(body),
	});
	if (!r.ok) throw Error(path + " " + r.status);
	return r.json();
}
async function bot() {
	const titles = [
		"Will the Aurora mission launch by March?",
		"Will Harbor City win the cup?",
		"Will the Atlas index finish above 5,000?",
	];
	for (const title of titles)
		await pool.query(
			"insert into markets(title,rule,closes,status) select $1,'Fictional scenario. Resolved by the simulation operator.',now()+interval '30 days','active' where not exists(select from markets where title=$1)",
			[title],
		);
	const markets = (
		await pool.query(
			"select id from markets where title=any($1) and status='active' order by title",
			[titles],
		)
	).rows;
	const accounts = await Promise.all(
		["YES", "NO"].map(async (outcome) => {
			const credentials = {
				email: crypto.randomUUID() + "@bot.invalid",
				password: crypto.randomUUID(),
			};
			const u = await post("/auth/register", credentials);
			await pool.query("update users set role='bot' where id=$1", [u.id]);
			return { outcome, credentials, token: u.token };
		}),
	);
	let price = 58;
	for (let i = 0; markets.length; i++) {
		if (i && i % 150 === 0)
			for (const a of accounts)
				a.token = (await post("/auth/login", a.credentials)).token;
		const market = markets[i % markets.length].id;
		price = Math.min(
			82,
			Math.max(20, price + Math.round(Math.random() * 8 - 4)),
		);
		// Alternate minting and burning to recycle escrow rather than
		// spending the entire demo grant on one-way flow.
		const inventory = await Promise.all(
			accounts.map(async (a) => {
				const r = await fetch(url + "/me/portfolio", {
					headers: { authorization: "Bearer " + a.token },
				});
				if (!r.ok) throw Error("portfolio unavailable");
				const w = await r.json();
				const holding = w.positions.find(
					(p: { market: string; outcome: string }) =>
						p.market === market && p.outcome === a.outcome,
				);
				return {
					balance: Number(w.balance),
					available: holding ? holding.qty - holding.reserved : 0,
				};
			}),
		);
		const low = inventory.some((p) => p.balance < 100);
		const sell =
			(low || Math.floor(i / markets.length) % 2 === 1) &&
			inventory.every((p) => p.available > 0);
		if (low && !sell) {
			await wait(3000);
			continue;
		}
		for (const a of accounts) {
			const p = a.outcome === "YES" ? price : 100 - price;
			const order = {
				market,
				action: sell ? "SELL" : "BUY",
				outcome: a.outcome,
				price: p,
				qty: 1,
				tif: "GTC",
			};
			await post("/orders", order, a.token);
			if (i < 9 && !sell)
				await post("/orders", { ...order, price: p - 6 - i, qty: 3 }, a.token);
		}
		await wait(3000);
	}
}
bot();
