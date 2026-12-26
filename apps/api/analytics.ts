import type { Express, RequestHandler } from "express";
import Redis from "ioredis";
import { pool } from "../../packages/db";
export async function performanceTable(uid?: string) {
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
	const { rows } = await pool.query(
		`select t.qty,t.price,t.market,o.userid,o.action,o.outcome,m.outcome as result,
(select price from trades where market=t.market order by seq desc limit 1) as last
from orders o join trades t on o.id in(t.maker,t.taker) join markets m on m.id=t.market
where ($1::text is null or o.userid=$1) order by t.market,t.seq`,
		[uid ?? null],
	);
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
// Cash plus reserved buy credits plus marked inventory minus the grant.
// Rebuild from current balances rather than replaying every trade per client.
export async function ranks() {
	const { rows } = await pool.query(`
with marks as (select distinct on (market) market,price from trades order by market,seq desc),
inventory as (select userid,sum(qty::bigint*case when outcome='YES' then price else 100-price end) as value
 from positions join marks using(market) group by userid),
holds as (select userid,sum(price*(qty-filled)) as value from orders where action='BUY' and status in ('pending','open') group by userid),
grants as (select account,sum(amount) as value from ledger where reason in ('grant','signup') and amount>0 group by account)
select userid as "user",(balance+coalesce(h.value,0)+i.value-g.value)::float as total from inventory i join accounts a on a.id=i.userid join grants g on g.account=i.userid left join holds h using(userid)
order by total desc,userid desc`);
	return rows;
}
export async function rebuild(redis: Redis) {
	const scores = await ranks();
	const batch = redis.multi().del("leaderboard");
	for (const r of scores) batch.zadd("leaderboard", r.total, r.user);
	await batch.expire("leaderboard", 60).exec();
}
let cache: Redis | undefined;
async function leaders() {
	try {
		cache ??= new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
			maxRetriesPerRequest: 1,
			enableOfflineQueue: false,
		});
		const pairs = await cache.zrevrange("leaderboard", 0, 19, "WITHSCORES");
		if (pairs.length)
			return Array.from({ length: pairs.length / 2 }, (_, i) => ({
				user: pairs[i * 2],
				total: Number(pairs[i * 2 + 1]),
			}));
	} catch {
		/* Redis is rebuildable. */
	}
	return (await ranks()).slice(0, 20);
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
		const [scores, top] = await Promise.all([
			performanceTable(res.locals.id),
			leaders(),
		]);
		const watches = (
			await pool.query(
				"select w.*,m.title,(select price from trades where market=m.id order by seq desc limit 1) as price from watches w join markets m on m.id=w.market where userid=$1",
				[res.locals.id],
			)
		).rows;
		res.json({
			watches,
			me: scores.find((r) => r.user === res.locals.id),
			top: top.map((r) => ({ ...r, user: r.user.slice(0, 8) })),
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
