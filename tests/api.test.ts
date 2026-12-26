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
	const market = await (
		await post("/admin/markets", {
			title: "Test only",
			rule: "Test result",
			closes: new Date(Date.now() + 60000),
		})
	).json();
	const path = "/admin/markets/" + market.id;
	assert.equal((await post(path + "/pause")).status, 400);
	assert.equal((await post(path + "/publish")).status, 200);
	assert.equal((await post(path + "/pause")).status, 200);
});
