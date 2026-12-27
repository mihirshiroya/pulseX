import { create } from "../apps/api/server";
import { pool } from "../packages/db";
import test from "node:test";
import assert from "node:assert/strict";
test("rotation, role and lifecycle", async (t) => {
	const app = await create();
	await app.listen(0, "127.0.0.1");
	t.after(() => app.close());
	const url = await app.getUrl();
	let token = "";
	function post(path: string, body = {}, cookie = "") {
		return fetch(url + path, {
			method: "POST",
			headers: {
				cookie,
				authorization: "Bearer " + token,
				"content-type": "application/json",
			},
			body: JSON.stringify(body),
		});
	}
	const reg = await post("/auth/register", {
		email: crypto.randomUUID() + "@example.org",
		password: "long-password",
	});
	const cookie = reg.headers.get("set-cookie")?.split(";")[0];
	const user = await reg.json();
	token = user.token;
	assert.equal((await post("/auth/refresh", {}, cookie)).status, 200);
	assert.equal((await post("/auth/refresh", {}, cookie)).status, 400);
	assert.equal((await post("/admin/markets")).status, 403);
	await pool.query("update users set role='admin' where id=$1", [user.id]);
	const other = crypto.randomUUID();
	await pool.query("insert into users(id,email) values($1,$1)", [other]);
	const pair = {
		first: other,
		second: user.id,
		evidence: "Confirmed test link",
	};
	assert.equal((await post("/admin/links", pair)).status, 200);
	assert.equal(
		(await post("/admin/links", { ...pair, remove: true })).status,
		200,
	);
	assert.equal(
		(
			await pool.query(
				"select * from audit where actor=$1 and action in ('link','unlink')",
				[user.id],
			)
		).rowCount,
		2,
	);
	const market = await (
		await post("/admin/markets", {
			title: "Test only",
			rule: "Test result",
			closes: new Date(Date.now() + 60000),
		})
	).json();
	const path = "/admin/markets/" + market.id;
	assert.equal(
		(await post(path + "/edit", { ...market, title: "Changed" })).status,
		200,
	);
	const second = await (await post("/admin/markets", market)).json();
	assert.equal(
		(await post("/admin/markets/" + second.id + "/delete")).status,
		200,
	);
	assert.equal((await post(path + "/pause")).status, 400);
	assert.equal((await post(path + "/publish")).status, 200);
	assert.equal((await post(path + "/delete")).status, 400);
	assert.equal((await post(path + "/pause")).status, 200);
});
test("Google identity binds verified subject and logout invalidates refresh", async (t) => {
	const previous = process.env.GOOGLE_CLIENT_ID;
	process.env.GOOGLE_CLIENT_ID = "local-test";
	const email = crypto.randomUUID() + "@example.org";
	const app = await create(async (sub, aud) => ({
		sub,
		aud,
		iss: "accounts.google.com",
		iat: 0,
		exp: 1,
		email,
		email_verified: sub !== "unverified",
	}));
	await app.listen(0, "127.0.0.1");
	t.after(async () => {
		await app.close();
		if (previous === undefined) delete process.env.GOOGLE_CLIENT_ID;
		else process.env.GOOGLE_CLIENT_ID = previous;
	});
	const url = await app.getUrl();
	const post = (path: string, credential = "", cookie = "") =>
		fetch(url + "/auth/" + path, {
			method: "POST",
			headers: { cookie, "content-type": "application/json" },
			body: JSON.stringify({ credential }),
		});
	assert.equal((await post("google", "unverified")).status, 400);
	const user = await post("google", "subject");
	assert.equal(user.status, 200);
	assert.equal((await post("google", "different")).status, 400);
	const cookie = user.headers.get("set-cookie")?.split(";")[0];
	assert.equal((await post("logout", "", cookie)).status, 200);
	assert.equal((await post("refresh", "", cookie)).status, 400);
});
import { closeExpired } from "../apps/worker/expiry";
test("expiry queues one close marker even with concurrent schedulers", async () => {
	const { id } = (
		await pool.query(
			"insert into markets(title,rule,closes,status) values('due','test',now(),'paused') returning id",
		)
	).rows[0];
	await Promise.all([closeExpired(), closeExpired()]);
	assert.equal(
		(
			await pool.query(
				"select * from outbox where market=$1 and payload->>'type'='CloseMarket'",
				[id],
			)
		).rowCount,
		1,
	);
	assert.equal(
		(await pool.query("select status from markets where id=$1", [id])).rows[0]
			.status,
		"closed",
	);
});
