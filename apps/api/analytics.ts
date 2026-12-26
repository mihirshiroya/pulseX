import type { Express, RequestHandler } from "express";
import type Redis from "ioredis";
import { pool } from "../../packages/db";
export async function performanceTable() {
	const positions = new Map<
		string,
		{
			user: string;
			qty: number;
			cost: number;
			realized: number;
			mark: number;
			resolved: boolean;
		}
	>();
	const { rows } =
		await pool.query(`select t.*,o.userid,o.action,o.outcome,m.outcome as result,
last_value(t.price) over(partition by t.market order by t.seq rows between unbounded preceding and unbounded following) as last
from trades t join orders o on o.id in(t.maker,t.taker) join markets m on m.id=t.market order by t.market,t.seq`);
	for (const r of rows) {
		const key = r.userid + r.market + r.outcome;
		const yes = r.outcome === "YES";
		const mark = r.result
			? r.result === "VOID"
				? 50
				: r.result === r.outcome
					? 100
					: 0
			: yes
				? r.last
				: 100 - r.last;
		const p = positions.get(key) || {
			user: r.userid,
			qty: 0,
			cost: 0,
			realized: 0,
			mark,
			resolved: Boolean(r.result),
		};
		const value = (yes ? r.price : 100 - r.price) * r.qty;
		if (r.action === "BUY") {
			p.qty += r.qty;
			p.cost += value;
		} else {
			const basis = (p.cost * r.qty) / p.qty;
			p.realized += value - basis;
			p.qty -= r.qty;
			p.cost -= basis;
		}
		positions.set(key, p);
	}
	const scores = new Map<
		string,
		{ user: string; realized: number; unrealized: number }
	>();
	for (const p of positions.values()) {
		const row = scores.get(p.user) || {
			user: p.user,
			realized: 0,
			unrealized: 0,
		};
		row.realized += p.realized;
		row[p.resolved ? "realized" : "unrealized"] += p.qty * p.mark - p.cost;
		scores.set(p.user, row);
	}
	return [...scores.values()]
		.map((r) => ({ ...r, total: Math.round(r.realized + r.unrealized) }))
		.sort((a, b) => b.total - a.total || a.user.localeCompare(b.user));
}
export async function rebuild(redis: Redis) {
	const scores = await performanceTable();
	const batch = redis.multi().del("leaderboard");
	for (const r of scores) batch.zadd("leaderboard", r.total, r.user);
	await batch.exec();
}
export function analytics(api: Express, auth: RequestHandler) {
	api.get("/markets/:id/candles", async (req, res) => {
		res.json(
			(
				await pool.query(
					"select * from candles where market=$1 order by minute desc limit 1440",
					[req.params.id],
				)
			).rows,
		);
	});
	api.get("/me/stats", auth, async (_, res) => {
		const scores = await performanceTable();
		const watches = (
			await pool.query(
				"select w.*,m.title,(select price from trades where market=m.id order by seq desc limit 1) as price from watches w join markets m on m.id=w.market where userid=$1",
				[res.locals.id],
			)
		).rows;
		res.json({
			watches,
			me: scores.find((r) => r.user === res.locals.id),
			top: scores.slice(0, 20).map((r) => ({ ...r, user: r.user.slice(0, 8) })),
		});
	});
	api.post("/me/watch", auth, async (req, res) => {
		const { market, target } = req.body;
		if (target === null)
			await pool.query("delete from watches where userid=$1 and market=$2", [
				res.locals.id,
				market,
			]);
		else
			await pool.query(
				"insert into watches values($1,$2,$3) on conflict(userid,market) do update set target=$3",
				[res.locals.id, market, target],
			);
		res.json({});
	});
}
