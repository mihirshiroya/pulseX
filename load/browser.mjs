import { chromium } from "@playwright/test";
import pg from "pg";
import assert from "node:assert/strict";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
assert.ok(["localhost", "127.0.0.1"].includes(db.host));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const title = "Arrival " + crypto.randomUUID();
const { id: market } = (
	await db.query(
		"insert into markets(title,rule,closes,status) values($1,'Browser timing',now()+interval '1 hour','active') returning id",
		[title],
	)
).rows[0];
const base = "http://127.0.0.1:4000";
async function post(path, body, token = "") {
	const result = await fetch(base + path, {
		method: "POST",
		headers: {
			authorization: "Bearer " + token,
			"content-type": "application/json",
			"Idempotency-Key": crypto.randomUUID(),
		},
		body: JSON.stringify(body),
	});
	assert.equal(result.status, 200);
	return result.json();
}
try {
	const traders = await Promise.all(
		["YES", "NO"].map(async (outcome) => ({
			outcome,
			token: (
				await post("/auth/register", {
					email: crypto.randomUUID() + "@example.org",
					password: crypto.randomUUID(),
				})
			).token,
		})),
	);
	const page = await browser.newPage();
	await page.goto("http://localhost:3000");
	await page.getByText(/Live · Simulated/).waitFor();
	await page.getByLabel("Search markets").fill(title);
	await page.getByText(title, { exact: true }).first().click();
	await page.getByRole("heading", { name: title }).waitFor();
	const samples = [];
	for (let i = 0; i < 40; i++) {
		const previous = await page
			.locator("[data-execution]")
			.first()
			.evaluateAll((nodes) => nodes[0]?.dataset.seq);
		const received = page.evaluate(
			(old) =>
				new Promise((resolve, reject) => {
					const timer = setTimeout(() => {
						observer.disconnect();
						reject(Error("trade not visible"));
					}, 6000);
					const observer = new MutationObserver(() => {
						const trade = document.querySelector("[data-execution]");
						if (trade && trade.dataset.seq !== old) {
							const stamp = Date.parse(trade.dataset.execution);
							clearTimeout(timer);
							observer.disconnect();
							requestAnimationFrame(() =>
								requestAnimationFrame(() => resolve(Date.now() - stamp)),
							);
						}
					});
					observer.observe(document.body, { childList: true, subtree: true });
				}),
			previous,
		);
		await Promise.all(
			traders.map(({ outcome, token }) =>
				post(
					"/orders",
					{ market, action: "BUY", outcome, price: 50, qty: 1, tif: "GTC" },
					token,
				),
			),
		);
		samples.push(await received);
	}
	const p95 = samples.sort((a, b) => a - b)[37];
	console.log(
		JSON.stringify({
			count: samples.length,
			tradeToBrowserP95: p95,
			min: samples[0],
			max: samples.at(-1),
		}),
	);
	assert.ok(samples[0] >= 0 && p95 < 250);
} finally {
	await browser.close();
	await db.query("update markets set status='paused' where id=$1", [market]);
	await db.end();
}
