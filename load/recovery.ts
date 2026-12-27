// Run on the private test stack with the normal app processes stopped.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { pool, tx, postTransaction } from "../packages/db";
import { place } from "../apps/api/orders";
import { Book } from "../apps/engine/book";
const market = crypto.randomUUID();
const users = [crypto.randomUUID(), crypto.randomUUID()];
function start(path: string) {
	return spawn(process.execPath, ["--import", "tsx", "apps/" + path + ".ts"], {
		stdio: ["ignore", "ignore", "inherit"],
	});
}
const count = async () =>
	Number(
		(await pool.query("select count(*) from trades where market=$1", [market]))
			.rows[0].count,
	);
async function until(check: () => Promise<boolean>) {
	for (let n = 0; n < 600; n++) {
		if (await check()) return;
		await sleep(200);
	}
	throw Error("pipeline failed to drain");
}
async function main() {
	assert.ok(
		["127.0.0.1", "localhost"].includes(
			new URL(process.env.DATABASE_URL || "").hostname,
		),
	);
	await tx(async (c) => {
		for (const u of users) {
			await c.query("insert into users(id,email) values($1,$1)", [u]);
			await postTransaction(c, "issuer", u, 10000, "grant");
		}
		await c.query(
			"insert into markets(id,title,rule,closes,status) values($1,'Recovery drill','Local fixture',now()+interval '1 hour','active')",
			[market],
		);
	});
	const services = ["worker/relay", "engine/service", "worker/settle"];
	const children = services.map(start);
	const book = new Book();
	let i = 0;
	async function send() {
		const index = i++ % 2;
		const userId = users[index];
		const order = await place(userId, String(i), {
			market,
			action: "BUY",
			outcome: index ? "NO" : "YES",
			price: 50,
			qty: 1,
			tif: "GTC",
		});
		book.place({ ...order, userId });
	}
	try {
		await send();
		await send();
		await until(async () => (await count()) === 1);
		const flow = (async () => {
			for (let j = 0; j < 199; j++) {
				await send();
				await sleep(12);
			}
		})();
		await until(async () => (await count()) >= 5);
		for (const [index, path] of services.entries()) {
			const child = children[index];
			const exit = once(child, "exit");
			assert.ok(child.kill("SIGKILL"));
			await exit;
			children[index] = start(path);
			console.log("Restarted", path, "after", i, "submissions");
			await sleep(100);
		}
		await flow;
		await until(
			async () =>
				(await count()) === 100 &&
				(
					await pool.query(
						"select * from orders where market=$1 and status='pending'",
						[market],
					)
				).rowCount === 0,
		);
		const state = (
			await pool.query("select state from snapshots where market=$1", [market])
		).rows[0].state;
		const recovered = Book.restore(state);
		assert.equal(recovered.sequence, book.sequence);
		assert.deepEqual(
			recovered.orders.map((o) => [o.id, o.left]),
			book.orders.map((o) => [o.id, o.left]),
		);
		assert.equal(
			(
				await pool.query("select balance from accounts where id=$1", [
					"escrow:" + market,
				])
			).rows[0].balance,
			"10000",
		);
		assert.equal(
			(
				await pool.query(
					"select count(*)::int n from processed where market=$1",
					[market],
				)
			).rows[0].n,
			book.sequence,
		);
		console.log(
			"Recovered",
			i,
			"orders, 100 trades,",
			book.sequence,
			"events and one open order",
		);
		await tx(async (c) => {
			await c.query("update markets set status='closed' where id=$1", [market]);
			await c.query(
				"insert into outbox(market,topic,payload) values($1,'order.commands',$2)",
				[market, { type: "CloseMarket" }],
			);
		});
		await until(async () =>
			Boolean(
				(await pool.query("select drained from markets where id=$1", [market]))
					.rows[0].drained,
			),
		);
	} finally {
		for (const child of children) child.kill("SIGTERM");
		await pool.end();
	}
}
main();
