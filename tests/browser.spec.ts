import { test, expect } from "@playwright/test";
import { pool } from "../packages/db";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM } });
test("two traders mint one pair", async ({ browser }) => {
	test.setTimeout(60000);
	const title = "Launch " + crypto.randomUUID();
	const id = (
		await pool.query(
			"insert into markets(title,rule,status,closes) values($1,'Browser test','active',now()+interval '1 hour') returning id",
			[title],
		)
	).rows[0].id;
	try {
		const pages = await Promise.all(
			["YES", "NO"].map(async (side) => {
				const p = await browser.newPage();
				p.on("pageerror", (e) => console.log(e.message));
				await p.goto("http://localhost:3000");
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
	} finally {
		await pool.query("update markets set status='paused' where id=$1", [id]);
	}
});
