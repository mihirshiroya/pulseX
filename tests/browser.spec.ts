import { test, expect } from "@playwright/test";
import { pool } from "../packages/db";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM } });
const origin = "http://localhost:" + (process.env.WEB_PORT || "3000");
test("two traders mint one pair and a disconnected observer catches up", async ({
	browser,
}) => {
	test.setTimeout(60000);
	const title = "Launch " + crypto.randomUUID();
	const id = (
		await pool.query(
			"insert into markets(title,rule,status,closes) values($1,'Browser test','active',now()+interval '1 hour') returning id",
			[title],
		)
	).rows[0].id;
	try {
		const observer = await browser.newPage();
		let disconnect: (() => Promise<void>) | undefined;
		await observer.routeWebSocket(/\/stream\?/, (client) => {
			const upstream = client.connectToServer();
			disconnect = async () => {
				await upstream.close();
				await client.close();
			};
		});
		await observer.goto(origin);
		await observer.getByText(title, { exact: true }).first().click();
		await expect(observer.getByText(/Live · Simulated/)).toBeVisible({
			timeout: 15000,
		});
		if (!disconnect) throw new Error("Observer stream missing");
		await observer.context().setOffline(true);
		await disconnect();
		await expect(observer.getByText(/Connecting · Simulated/)).toBeVisible();
		const pages = await Promise.all(
			["YES", "NO"].map(async (side) => {
				const p = await browser.newPage();
				p.on("pageerror", (e) => console.log(e.message));
				await p.goto(origin);
				await expect(p.getByText(/Live · Simulated/)).toBeVisible({
					timeout: 15000,
				});
				await p.getByText("Sign in", { exact: true }).click();
				await p
					.getByPlaceholder("email")
					.fill(crypto.randomUUID() + "@example.org");
				await p.getByPlaceholder("password").fill(crypto.randomUUID());
				await p.getByText("Create account").click();
				await p.getByText(title, { exact: true }).first().click();
				await p.getByText(side, { exact: true }).click();
				await p.getByText("Place order").click();
				return p;
			}),
		);
		for (const page of pages) {
			await expect(page.getByText("MINT · 1")).toBeVisible({ timeout: 15000 });
			await expect(page.getByText("9,950 cr")).toBeVisible();
			await page.getByText("Portfolio", { exact: true }).click();
			await expect(page.getByText(/1\/1 · filled/)).toBeVisible();
			await page.close();
		}
		await expect(observer.getByText("MINT · 1")).toHaveCount(0);
		await observer.context().setOffline(false);
		await expect(observer.getByText(/Live · Simulated/)).toBeVisible({
			timeout: 20000,
		});
		await expect(observer.getByText("MINT · 1")).toBeVisible();
		await observer.close();
	} finally {
		await pool.query("update markets set status='paused' where id=$1", [id]);
	}
});

test("mobile admin can inspect risk and confirm a settlement with evidence", async ({
	page,
}) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	const id = crypto.randomUUID();
	const examples: Record<string, unknown> = {
		"/auth/refresh": {
			email: "admin@example.org",
			role: "admin",
			token: "preview",
		},
		"/me/portfolio": { balance: 100, positions: [], orders: [] },
		"/me/ledger": [],
		"/me/stats": { me: { realized: 0, unrealized: 0 }, watches: [], top: [] },
		"/admin/markets": [
			{
				id,
				status: "closed",
				title: "Test settlement",
				rule: "Verified result",
				closes: new Date().toISOString(),
				drained: true,
			},
		],
		"/admin/risk": { pairs: [], outliers: null },
	};
	for (const [path, json] of Object.entries(examples))
		await page.route(origin + path, (r) => r.fulfill({ json }));
	const submissions: unknown[] = [];
	await page.route(origin + "/admin/markets/" + id + "/resolve", (route) => {
		submissions.push(route.request().postDataJSON());
		return route.fulfill({ json: {} });
	});
	await page.goto(origin);
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await click("Admin");
	await expect(page.getByText("Test settlement", { exact: true })).toBeVisible({
		timeout: 15000,
	});
	await click("Risk alerts");
	await expect(page.getByText("Activity analysis unavailable.")).toBeVisible();
	const filter = page.getByLabel("Filter markets");
	await filter.fill("absent");
	await expect(page.getByText("No matching markets.")).toBeVisible();
	await filter.clear();
	await click("resolve");
	await click("Cancel");
	expect(submissions).toEqual([]);
	await click("resolve");
	await page.getByLabel("Outcome").selectOption("VOID");
	await page
		.getByLabel("Evidence", { exact: true })
		.filter({ visible: true })
		.fill("Official cancellation");
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(390);
	await click("Confirm resolve");
	await expect
		.poll(() => submissions)
		.toEqual([{ outcome: "VOID", evidence: "Official cancellation" }]);
});
