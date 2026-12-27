import assert from "node:assert/strict";
import test from "node:test";
import { create } from "../apps/api/server";
import { settle, resolve } from "../apps/worker/settle";
import { summarizeForecasts } from "../apps/web/app/scores";
import { pool, tx } from "../packages/db";
test("private revisions capture the trade at save time, enforce cutoffs and reject concurrent edits", async (t) => {
	const app = await create();
	await app.listen(0, "127.0.0.1");
	t.after(() => app.close());
	const url = await app.getUrl();
	async function register() {
		const res = await fetch(url + "/auth/register", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				email: crypto.randomUUID() + "@example.org",
				password: "long-password",
			}),
		});
		assert.equal(res.status, 200);
		return res.json();
	}
	const a = await register(),
		b = await register();
	const id = crypto.randomUUID();
	await pool.query(
		"insert into markets(id,title,rule,closes) values($1,'Test','Test',now()+interval '1 hour')",
		[id],
	);
	const path = "/" + id;
	function request(token: string, suffix = path, body?: object) {
		return fetch(url + "/me/forecasts" + suffix, {
			method: body ? "POST" : "GET",
			headers: {
				"Content-Type": "application/json",
				authorization: "Bearer " + token,
			},
			body: body ? JSON.stringify(body) : undefined,
		});
	}
	const first = { probability: 0, note: "My private reasoning", previous: 0 };
	assert.equal((await request("")).status, 401);
	assert.equal((await request(a.token, path, first)).status, 409);
	await pool.query("update markets set status='active' where id=$1", [id]);
	for (const values of [
		{ probability: 101 },
		{ probability: 3.5 },
		{ probability: -1 },
		{ note: "a".repeat(501) },
		{ userid: b.id },
		{ price: 72 },
		{ previous: -1 },
	]) {
		assert.equal(
			(await request(a.token, path, { ...first, ...values })).status,
			400,
		);
	}
	const original = await request(a.token, path, first);
	assert.equal(original.status, 201);
	assert.equal((await original.json()).price, null);
	assert.equal((await request(a.token, path, first)).status, 409);
	await pool.query(
		"insert into trades(market,seq,kind,price,qty) values($1,1,'MINT',62,1)",
		[id],
	);
	const revision = { previous: 1, probability: 100, note: "Changed" };
	const concurrent = await Promise.all([
		request(a.token, path, revision),
		request(a.token, path, revision),
	]);
	assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409]);
	await pool.query(
		"insert into trades(market,seq,kind,price,qty) values($1,2,'MINT',30,1)",
		[id],
	);
	const response = await request(a.token);
	assert.match(response.headers.get("cache-control") ?? "", /no-store/);
	const rows = await response.json();
	assert.deepEqual(
		rows.map((r: { revision: number; price: number | null }) => [
			r.revision,
			r.price,
		]),
		[
			[2, 62],
			[1, null],
		],
	);
	assert.deepEqual(await (await request(b.token)).json(), []);
	assert.deepEqual(await (await request(b.token, "")).json(), []);
	assert.equal((await request(b.token, path, first)).status, 201);
	assert.equal(
		(await (await request(a.token, path + "?before=2")).json())[0].note,
		first.note,
	);
	for (const status of ["paused", "closed", "active"]) {
		await pool.query(
			"update markets set status=$2,closes=case when $2='active' then now() else closes end where id=$1",
			[id, status],
		);
		assert.equal(
			(await request(a.token, path, { ...revision, previous: 2 })).status,
			409,
		);
	}
	await pool.query("update markets set status='closed' where id=$1", [id]);
	await settle({ type: "CLOSED", marketId: id, seq: 1 });
	await tx((c) => resolve(c, id, "NO", "Official result"));
	const latest = await (await request(a.token, "")).json();
	assert.equal(latest.length, 1);
	assert.equal(latest[0].probability, 100);
	assert.equal(latest[0].evidence, "Official result");
	const summary = summarizeForecasts(latest);
	assert.equal(summary.count, 1);
	assert.equal(summary.mean, 1);
	assert.equal(summary.benchmark, 0.3844);
	assert.equal(
		(await pool.query("select balance from accounts where id=$1", [a.id]))
			.rows[0].balance,
		"10000",
	);
	assert.equal(
		(await pool.query("select * from orders where market=$1", [id])).rowCount,
		0,
	);
});
