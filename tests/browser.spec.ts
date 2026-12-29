import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { pool } from "../packages/db";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM } });
const origin = "http://localhost:" + (process.env.WEB_PORT || "3000");
test("two traders mint one pair and a disconnected observer catches up", async ({
	browser,
}) => {
	test.setTimeout(120000);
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
			if (page !== pages[0]) {
				await page.getByRole("button", { name: "Payout scenarios" }).click();
				await expect(page.locator(".scenarioMatrix dd")).toHaveText([
					"0 cr",
					"100 cr",
					"50 cr",
				]);
				await page.getByLabel("Case A for " + title).selectOption("NO");
				await expect(page.locator(".caseGrid b")).toHaveText([
					"100 cr",
					"100 cr",
					"0 cr",
				]);
				await page.close();
			}
		}
		await expect(observer.getByText("MINT · 1")).toHaveCount(0);
		await observer.context().setOffline(false);
		await expect(observer.getByText(/Live · Simulated/)).toBeVisible({
			timeout: 20000,
		});
		await expect(observer.getByText("MINT · 1")).toBeVisible();
		await observer.close();
		const trader = pages[0];
		await trader.setViewportSize({ width: 390, height: 844 });
		await trader.getByRole("button", { name: "Payout scenarios" }).click();
		await expect(trader.locator(".caseGrid b")).toHaveText([
			"50 cr",
			"100 cr",
			"+50 cr",
		]);
		await expect(trader.locator(".scenarioRange b")).toHaveText([
			"0 cr",
			"100 cr",
			"100 cr",
		]);
		await expect(trader.locator(".scenarioMatrix dd")).toHaveText([
			"100 cr",
			"0 cr",
			"50 cr",
		]);
		await trader.getByRole("button", { name: "Overview", exact: true }).click();
		await trader.getByLabel("Filter orders").selectOption("Working");
		await expect(trader.getByText("No matching orders")).toBeVisible();
		await trader.getByLabel("Filter orders").selectOption("Finished");
		await trader
			.locator(".orders")
			.getByRole("button", { name: title })
			.click();
		await expect(trader.getByRole("heading", { name: title })).toBeVisible();
		await trader.getByRole("button", { name: "Watch price" }).click();
		await trader.getByLabel("YES target in credits").fill("77");
		await trader.getByText("Save alert").click();
		await expect(trader.getByText("Price alert saved")).toBeVisible();
		await trader.getByText("Portfolio", { exact: true }).click();
		await trader
			.getByRole("button", { name: "Remove alert for " + title })
			.click();
		await expect(trader.getByText("Alert removed")).toBeVisible();
		await trader.reload();
		await expect(trader.getByText("9,950 cr")).toBeVisible({ timeout: 15000 });
		await trader.getByText("Portfolio", { exact: true }).click();
		await expect(trader.getByText(/Use the bell/)).toBeVisible();
		await trader.getByText("History", { exact: true }).click();
		await trader.getByLabel("Search wallet").fill("reserve");
		await trader.getByRole("button", { name: "Debits", exact: true }).click();
		await expect(trader.locator(".totals")).toContainText("-50 cr");
		const file = trader.waitForEvent("download");
		await trader.getByText("Export CSV (1)").click();
		const csv = await readFile(await (await file).path(), "utf8");
		expect(csv.trim().split("\r\n")).toHaveLength(2);
		expect(csv).toContain('"reserve",-50');
		expect(
			await trader.evaluate(() => document.documentElement.scrollWidth),
		).toBe(390);
		await trader.getByRole("button", { name: "Markets", exact: true }).click();
		await trader.getByRole("button", { name: "Screener", exact: true }).click();
		const scanned = trader.locator(".scanRow").filter({ hasText: title });
		await expect(scanned.locator("dd")).toHaveText([
			"50%",
			"0 pp",
			"50 / 50%",
			"1",
			"1",
		]);
		await trader.getByRole("button", { name: "1h", exact: true }).click();
		await scanned.getByRole("button", { name: title, exact: true }).click();
		await expect(trader.getByRole("heading", { name: title })).toBeVisible();
		await trader.getByRole("button", { name: "Insights", exact: true }).click();
		await trader.getByLabel("Primary market").selectOption(id);
		await expect(trader.locator(".studyChart h2")).toHaveText(title, {
			timeout: 15000,
		});
		await expect(trader.locator(".inspector dd")).toHaveText([
			"50%",
			"50%",
			"50%",
			"50%",
			"1",
			"1",
			"50.00 cr",
		]);
		const bounds = await pool.query(
			`
          select to_char(max(at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cutoff
          from trades where market=$1`,
			[id],
		);
		const historyFile = trader.waitForEvent("download");
		await trader.getByRole("button", { name: "Export history CSV" }).click();
		const historyCsv = await readFile(await (await historyFile).path(), "utf8");
		expect(historyCsv.trim().split("\r\n")).toHaveLength(2);
		expect(historyCsv).toContain(
			"," + bounds.rows[0].cutoff + ",50,50,50,50,1,1,50.0000",
		);
		await trader.getByLabel("Inspect interval").press("ArrowLeft");
		await expect(trader.getByText("No trades in this interval.")).toBeVisible();
		await trader.getByLabel("Inspect interval").press("End");
		await trader.getByRole("button", { name: "NO", exact: true }).click();
		await expect(trader.getByText("NO close")).toBeVisible();
		await trader.getByRole("button", { name: "7d" }).click();
		await expect(trader.getByText(/60 min intervals/)).toBeVisible();
		expect(
			await trader.evaluate(() => document.documentElement.scrollWidth),
		).toBe(390);
		await trader
			.getByRole("button", { name: "Open market", exact: true })
			.click();
		await expect(trader.getByRole("heading", { name: title })).toBeVisible();
		await trader.close();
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

test("discovery combines persistent bookmarks, sorting, search and reset", async ({
	page,
}) => {
	test.setTimeout(60000);
	const markets = ["Zulu launch", "Aster cup"].map((title, i) => ({
		id: crypto.randomUUID(),
		title,
		status: "active",
		rule: "Test",
		closes: "2030-01-0" + (2 - i) + "T00:00:00Z",
	}));
	await page.route(origin + "/markets", (r) => r.fulfill({ json: markets }));
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto(origin);
	const save = page.getByRole("button", { name: "Save market", exact: true });
	await expect(page.getByRole("heading", { name: "Zulu launch" })).toBeVisible({
		timeout: 15000,
	});
	await save.click();
	await page.reload();
	await expect(save).toHaveAttribute("aria-pressed", "true", {
		timeout: 15000,
	});
	for (const value of ["close", "title"]) {
		await page.getByLabel("Sort markets").selectOption(value);
		await expect(page.locator(".tile").first()).toContainText("Aster cup");
	}
	await page.getByText("Saved only").click();
	await expect(page.locator(".tile")).toHaveCount(1);
	await page.getByLabel("Search markets").fill("Aster");
	await page.getByText("Show all markets").click();
	await expect(page.locator(".tile")).toHaveCount(2);
	await save.click();
	await expect(save).toHaveAttribute("aria-pressed", "false");
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
});

test("trade preview converts book clicks, time in force and payoff without placing orders", async ({
	page,
}) => {
	test.setTimeout(60000);
	const id = crypto.randomUUID();
	await page.route(origin + "/markets", (r) =>
		r.fulfill({
			json: [
				{
					id,
					status: "active",
					title: "Cup preview",
					closes: "2030-01-01T00:00:00Z",
					rule: "Test",
				},
			],
		}),
	);
	await page.route(origin + "/markets/" + id + "/snapshot", (r) =>
		r.fulfill({
			json: {
				id,
				seq: 10,
				trades: [],
				book: [
					{ price: 45, bid: true, qty: 2 },
					{ price: 51, bid: false, qty: 3 },
				],
			},
		}),
	);
	await page.goto(origin);
	await expect(page.getByText("YES spread 6 cr · Midpoint 48 cr")).toBeVisible({
		timeout: 15000,
	});
	await page.getByRole("button", { name: "NO", exact: true }).click();
	await page
		.getByRole("button", { name: "Set NO limit to 55 credits" })
		.click();
	await expect(page.getByLabel("Limit price", { exact: true })).toHaveValue(
		"55",
	);
	await page.getByLabel("Shares", { exact: true }).fill("4");
	await expect(page.getByText("2/4 @ 55.00 cr")).toBeVisible();
	await page.getByLabel("Time in force").selectOption("FOK");
	await expect(
		page.getByText("Insufficient depth for fill or kill"),
	).toBeVisible();
	await page.getByText("Outcome preview").click();
	await expect(page.getByText("+180 cr")).toBeVisible();
	await page.getByRole("button", { name: "Sell", exact: true }).click();
	await expect(page.getByText("Outcome preview")).toHaveCount(0);
});

test("private forecast saves revisions without orders and survives reload", async ({
	page,
}) => {
	test.setTimeout(90000);
	const title = "Forecast " + crypto.randomUUID();
	const { id } = (
		await pool.query(
			"insert into markets(title,rule,status,closes) values($1,'Test result','active',now()+interval '1 hour') returning id",
			[title],
		)
	).rows[0];
	try {
		const registered = await page.request.post(origin + "/auth/register", {
			data: {
				email: crypto.randomUUID() + "@example.org",
				password: crypto.randomUUID(),
			},
		});
		expect(registered.ok()).toBe(true);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(origin);
		const click = (name: string) =>
			page.getByRole("button", { name, exact: true }).click();
		async function open() {
			await expect(page.getByText("10,000 cr", { exact: true })).toBeVisible({
				timeout: 20000,
			});
			await page.getByLabel("Search markets").fill(title);
			await expect(page.getByRole("heading", { name: title })).toBeVisible();
			await click("My forecast");
		}
		await open();
		await page.getByLabel("YES probability (%)").fill("70");
		await page.getByLabel("Reasoning (optional)").fill("Early signs");
		await click("Save forecast");
		await expect(page.getByText("Forecast saved")).toBeVisible();
		await page.getByLabel("YES probability (%)").fill("80");
		await page.getByLabel("Reasoning (optional)").fill("Another report");
		await click("Save revision");
		await expect(page.locator(".revision")).toHaveCount(2);
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBe(390);
		await page.reload();
		await open();
		await expect(page.getByLabel("YES probability (%)")).toHaveValue("80");
		await expect(page.locator(".revision").last()).toContainText("Early signs");
		await click("Journal");
		await expect(page.getByText("2 revisions")).toBeVisible();
		await page.getByLabel("Forecast stage").selectOption("Waiting");
		await expect(page.getByText("No matching forecasts")).toBeVisible();
		await click("Clear filters");
		await page.getByLabel("Search forecasts").fill("report");
		await page.getByLabel("Sort forecasts").selectOption("gap");
		const file = page.waitForEvent("download");
		await click("Export forecasts (1)");
		const csv = await readFile(await (await file).path(), "utf8");
		expect(csv).toContain('2,80,,"Another report"');
		expect(csv).not.toContain("Early signs");
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBe(390);
		await click(title);
		await expect(page.locator(".revision")).toHaveCount(2);
		expect(
			(await pool.query("select id from orders where market=$1", [id]))
				.rowCount,
		).toBe(0);
	} finally {
		await pool.query("update markets set status='paused' where id=$1", [id]);
	}
});

test("journal scoring compares only matching settled forecasts and follows filters", async ({
	page,
}) => {
	test.setTimeout(60000);
	const sample = {
		market: "A",
		title: "City cup",
		probability: 70,
		price: 60,
		revision: 2,
		note: "Starting lineup",
		recorded: "2026-01-01T00:00:00Z",
		closes: "2026-01-02T00:00:00Z",
		outcome: "YES",
		status: "resolved",
		evidence: "Official score",
	};
	const rows = [
		sample,
		{
			...sample,
			market: "B",
			title: "Index",
			price: null,
			note: "No quote",
			outcome: "NO",
		},
		{
			...sample,
			market: "C",
			title: "Rocket",
			note: "Delay",
			status: "cancelled",
			outcome: "VOID",
		},
	];
	const data: Record<string, unknown> = {
		"/auth/refresh": {
			email: "alex@example.org",
			role: "trader",
			token: "sample",
		},
		"/me/stats": { watches: [], top: [] },
		"/me/portfolio": { balance: 10000, positions: [], orders: [] },
		"/me/ledger": [],
		"/me/forecasts": rows,
		"/markets": [],
	};
	for (const [path, json] of Object.entries(data))
		await page.route(origin + path, (r) => r.fulfill({ json }));
	await page.goto(origin);
	await expect(page.getByText("10,000 cr", { exact: true })).toBeVisible({
		timeout: 15000,
	});
	await page.getByRole("button", { name: "Journal", exact: true }).click();
	await expect(page.locator(".scoreSummary strong")).toHaveText("0.2900");
	await expect(page.locator(".comparison b")).toHaveText(["0.0900", "0.1600"]);
	await expect(page.locator(".band")).toContainText("1 YES out of 2");
	await expect(page.locator(".evidence").first()).toContainText(
		"Official score",
	);
	await page.setViewportSize({ width: 320, height: 850 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	await page.getByLabel("Search forecasts").fill("No quote");
	await expect(page.locator(".scoreSummary strong")).toHaveText("0.4900");
	await expect(page.locator(".comparison")).toHaveCount(0);
	await page.getByLabel("Search forecasts").clear();
	await page.getByLabel("Forecast stage").selectOption("Void");
	await expect(page.getByText(/No scored forecasts/)).toBeVisible();
	await expect(page.locator(".band")).toHaveCount(0);
});

async function mockInsights(page: Page, onLoad: () => void = () => {}) {
	const markets = ["Cup final", "Atlas index", "Rocket test"].map(
		(title, i) => ({
			id: "m" + i,
			title,
			status: "active",
			closes: "2030-01-01T00:00:00Z",
			rule: "Test",
		}),
	);
	await page.route(origin + "/markets", (route) =>
		route.fulfill({ json: markets }),
	);
	const end = "2026-02-03T10:00:00.000Z";
	const bars = [
		{
			slot: 0,
			open: 35,
			high: 60,
			low: 30,
			close: 50,
			volume: 4,
			trades: 4,
			value: 175,
		},
		{
			slot: 1,
			open: 55,
			high: 55,
			low: 55,
			close: 55,
			volume: 3,
			trades: 1,
			value: 165,
		},
		{
			slot: 59,
			open: 80,
			high: 80,
			low: 80,
			close: 80,
			volume: 2,
			trades: 1,
			value: 160,
		},
	];
	await page.route("**/markets/*/insights?*", (route) => {
		onLoad();
		const url = new URL(route.request().url());
		const ids = [
			url.pathname.split("/")[2],
			...url.searchParams.getAll("compare"),
		];
		return route.fulfill({
			json: {
				end,
				asOf: end,
				anchored: true,
				seconds: 60,
				count: 60,
				series: ids.map((id) => ({
					...markets.find((m) => m.id === id),
					bars: id === "m2" ? [] : id === "m1" ? bars.slice(0, 1) : bars,
				})),
			},
		});
	});
}

test("insights compare sparse markets, invert NO prices and export the chosen series", async ({
	page,
}) => {
	test.setTimeout(90000);
	await mockInsights(page);
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await page.goto(origin);
	await click("Insights");
	await expect(page.locator(".studyChart h2")).toHaveText("Cup final", {
		timeout: 15000,
	});
	await click("Compare markets");
	await page.getByLabel("Find a market to compare").fill("index");
	await click("Add Atlas index");
	await click("Compare markets");
	await click("Add Rocket test");
	await expect(page.locator(".compareRow")).toHaveCount(3);
	await expect(page.locator(".priceLines").first().locator("line")).toHaveCount(
		1,
	);
	await click("NO");
	await expect(
		page.locator(".compareRow").first().locator("dd").first(),
	).toHaveText("20%");
	await expect(
		page.locator(".compareRow").nth(1).locator("dd").first(),
	).toHaveText("—");
	await page.getByLabel("Inspect interval").press("Home");
	await expect(page.locator(".inspector dd")).toHaveText([
		"65%",
		"70%",
		"40%",
		"50%",
		"4",
		"4",
		"56.25 cr",
	]);
	const file = page.waitForEvent("download");
	await click("Export history CSV");
	const csv = await readFile(await (await file).path(), "utf8");
	expect(csv.trim().split("\r\n")).toHaveLength(5);
	expect(csv).toContain(",65,70,40,50,4,4,56.2500");
	expect(csv).not.toContain("Rocket test");
	await page.setViewportSize({ width: 320, height: 820 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	await click("Remove Rocket test");
	await expect(page.locator(".compareRow")).toHaveCount(2);
	await click("Make primary");
	await expect(page.locator(".studyChart h2")).toHaveText("Atlas index");
	await click("Remove Cup final");
	await expect(page.locator(".comparisonGrid")).toHaveCount(0);
});

test("insights replay freezes comparisons, limits exports and refreshes on exit", async ({
	page,
}) => {
	test.setTimeout(90000);
	let requests = 0;
	await mockInsights(page, () => requests++);
	const button = (name: string) =>
		page.getByRole("button", { name, exact: true });
	await page.goto(origin);
	await button("Insights").click();
	await expect(page.locator(".studyChart h2")).toHaveText("Cup final", {
		timeout: 15000,
	});
	await button("Compare markets").click();
	await button("Add Atlas index").click();
	await expect(page.locator(".compareRow")).toHaveCount(2);
	const before = requests;
	await button("Start replay").click();
	const timeline = page.getByLabel("Replay timeline");
	await expect(timeline).toHaveValue("0");
	await expect(page.getByLabel("Primary market")).toBeDisabled();
	await expect(button("Make primary")).toBeDisabled();
	await expect(button("Refresh insights")).toBeDisabled();
	await expect(button("Open market")).toHaveCount(0);
	await expect(button("Previous interval")).toBeDisabled();
	await expect(page.locator(".priceLines circle")).toHaveCount(2);
	await expect(page.locator(".studyStats dd")).toHaveText([
		"+15 pp",
		"60 / 30%",
		"43.75 cr",
		"4",
		"4",
	]);
	await button("Next interval").click();
	await expect(page.locator(".priceLines circle")).toHaveCount(3);
	await expect(
		page.locator(".compareRow").last().locator("dd").first(),
	).toHaveText("—");
	await button("NO").click();
	await expect(page.locator(".quote")).toContainText("45%");
	const file = page.waitForEvent("download");
	await button("Export revealed CSV").click();
	const csv = await readFile(await (await file).path(), "utf8");
	expect(csv.trim().split("\r\n")).toHaveLength(4);
	expect(csv).toContain(",NO,");
	expect(csv).not.toContain("10:00:00");
	await page.getByLabel("Playback speed").selectOption("0.5");
	await button("Play").click();
	await button("Pause").click();
	await timeline.press("End");
	await expect(button("Next interval")).toBeDisabled();
	await button("Previous interval").click();
	await expect(page.locator(".inspector")).toContainText(
		"No trades in this interval",
	);
	await page.getByLabel("Playback speed").selectOption("4");
	await button("Play").click();
	await expect(timeline).toHaveValue("59");
	await expect(button("Play")).toBeDisabled();
	await expect(page.locator(".quote")).toContainText("20%");
	await page.setViewportSize({ width: 320, height: 820 });
	await button("Restart replay").click();
	await expect(timeline).toHaveValue("0");
	await expect(page.locator(".quote")).toContainText("50%");
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	expect(requests).toBe(before);
	await button("Exit replay").click();
	await expect(button("Start replay")).toBeVisible();
	await expect(page.locator(".quote")).toContainText("20%");
	expect(requests).toBe(before + 1);
});

async function scenarioFixture(page: Page) {
	const markets = ["Cup final", "Rocket launch", "Index close"].map(
		(title, i) => ({
			id: "s" + i,
			title,
			status: "active",
			closes: "2030-01-01T00:00:00Z",
			rule: "Example",
		}),
	);
	const positions = [
		{ market: "s0", outcome: "YES", qty: 6, reserved: 1 },
		{ market: "s0", outcome: "NO", qty: 4, reserved: 0 },
		{ market: "s1", outcome: "NO", qty: 3, reserved: 0 },
		{ market: "s2", outcome: "YES", qty: 1, reserved: 0 },
		{ market: "s2", outcome: "NO", qty: 1, reserved: 0 },
	];
	const fixtures: Record<string, unknown> = {
		"/markets": markets,
		"/auth/refresh": {
			email: "trader@example.org",
			role: "trader",
			token: "test",
		},
		"/me/portfolio": { id: "demo", balance: 4500, positions, orders: [] },
		"/me/ledger": [],
		"/me/stats": { watches: [], top: [] },
	};
	for (const [path, json] of Object.entries(fixtures))
		await page.route(origin + path, (r) => r.fulfill({ json }));
	const orders: string[] = [];
	await page.route(origin + "/orders", (r) => {
		orders.push(r.request().method());
		return r.abort();
	});
	await page.goto(origin);
	await expect(page.getByText("4,500 cr", { exact: true }).first()).toBeVisible(
		{ timeout: 15000 },
	);
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await click("Portfolio");
	await click("Payout scenarios");
	return { click, orders, positions };
}
test("portfolio scenarios compare custom outcomes and isolate copied cases without orders", async ({
	page,
}) => {
	test.setTimeout(90000);
	const { click, orders } = await scenarioFixture(page);
	const totals = page.locator(".caseGrid b");
	await expect(totals).toHaveText(["750 cr", "1,000 cr", "+250 cr"]);
	await expect(page.locator(".scenarioRow").first()).toContainText(
		"Rocket launch",
	);
	await page.getByLabel("Case A preset").selectOption("Minimum");
	await expect(totals).toHaveText(["500 cr", "1,000 cr", "+500 cr"]);
	await click("Copy A to B");
	await page.getByLabel("Case B for Cup final").selectOption("YES");
	await expect(totals).toHaveText(["500 cr", "700 cr", "+200 cr"]);
	await click("Swap");
	await expect(totals).toHaveText(["700 cr", "500 cr", "-200 cr"]);
	await page.setViewportSize({ width: 320, height: 820 });
	await click("Reset cases");
	await expect(totals).toHaveText(["750 cr", "1,000 cr", "+250 cr"]);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	expect(orders).toHaveLength(0);
});

test("portfolio scenarios filter, flag, export and respond to settled holdings", async ({
	page,
}) => {
	test.setTimeout(90000);
	const { click, positions, orders } = await scenarioFixture(page);
	await page.setViewportSize({ width: 390, height: 844 });
	const rows = page.locator(".scenarioRow");
	await expect(rows).toHaveCount(3);
	await expect(page.locator(".overLimit")).toHaveText("Flagged · 60%");
	await page.getByLabel("Concentration threshold").selectOption("60");
	await expect(page.locator(".overLimit")).toHaveCount(0);
	await page.getByLabel("Concentration threshold").selectOption("25");
	await click("Flagged only (2)");
	await expect(rows).toHaveCount(2);
	await page.getByLabel("Sort holdings").selectOption("Title");
	await expect(rows.first()).toContainText("Cup final");
	await page.getByLabel("Filter direction").selectOption("Extra YES");
	await page.getByLabel("Search holdings").fill("absent");
	await expect(
		page.getByText("No holdings match these filters."),
	).toBeVisible();
	await page.getByLabel("Search holdings").fill("CUP");
	await expect(rows).toHaveCount(1);
	await page.getByLabel("Case A for Cup final").selectOption("NO");
	const file = page.waitForEvent("download");
	await click("Export CSV (1)");
	const csv = await readFile(await (await file).path(), "utf8");
	expect(csv.trim().split("\r\n")).toHaveLength(2);
	expect(csv).toContain(
		'"Cup final",6,4,1,4,2,200,40.0000,25,Yes,600,400,500,NO,400,YES,600,200',
	);
	await click("Clear filters");
	await expect(rows).toHaveCount(3);
	positions.splice(0, positions.length);
	await expect(page.getByText("No holdings to model")).toBeVisible({
		timeout: 20000,
	});
	await click("Explore markets");
	await expect(page.getByLabel("Search markets")).toBeVisible();
	expect(orders).toHaveLength(0);
});

async function mockScan(page: Page) {
	const markets = [
		"Atlas cup",
		"Harbor election",
		"Lunar launch",
		"Quiet market",
	].map((title, i) => ({
		title,
		id: "scan" + i,
		rule: "Demo",
		status: "active",
		closes: "2030-01-01T00:00:00Z",
	}));
	await page.route(origin + "/markets", (route) =>
		route.fulfill({ json: markets }),
	);
	const rows = markets.map((m, i) => ({
		...m,
		open: i === 3 ? null : 50,
		last: [35, 60, 51, null][i],
		high: i === 3 ? null : 65,
		low: i === 3 ? null : 30,
		volume: i === 3 ? 0 : 100 - i * 10,
		trades: i === 3 ? 0 : 3,
		trend:
			i === 3
				? []
				: [
						{ slot: 0, price: 50 },
						{ slot: 1, price: 55 },
						{ slot: 23, price: [35, 60, 51][i] },
					],
	}));
	const asOf = "2029-12-31T13:00:00Z";
	const url = origin + "/markets/discovery/screen?*";
	await page.route(url, (route) =>
		route.fulfill({
			json: {
				range: new URL(route.request().url()).searchParams.get("range"),
				asOf,
				rows,
			},
		}),
	);
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	return { click, markets, asOf, url };
}

test("screener filters guest markets and opens a three-market NO comparison", async ({
	page,
}) => {
	test.setTimeout(80000);
	const { click, markets, asOf, url } = await mockScan(page);
	let fail = true;
	await page.route(url, (r) =>
		fail ? r.fulfill({ status: 503 }) : r.fallback(),
	);
	await page.goto(origin);
	await click("Screener");
	await expect(
		page.getByText("Could not load open markets.", { exact: false }),
	).toBeVisible();
	fail = false;
	await click("Retry");
	const rows = page.locator(".scanRow");
	await expect(rows).toHaveCount(4);
	await expect(rows.first().locator(".scanTrend line")).toHaveCount(1);
	await click("7d");
	await click("NO");
	await click("Bookmark Atlas cup");
	await click("Saved only");
	await expect(rows).toHaveCount(1);
	await expect(rows.first().locator("dd")).toHaveText([
		"65%",
		"+15 pp",
		"35 / 70%",
		"100",
		"3",
	]);
	await click("Compare Atlas cup");
	await click("Clear filters");
	await page.getByLabel("Rank by").selectOption("Nearest 50%");
	await expect(rows.first()).toContainText("Lunar launch");
	await page.getByLabel("Price move").selectOption("Falling");
	await expect(rows).toHaveCount(2);
	await click("Compare Lunar launch");
	await click("Compare Harbor election");
	await click("Clear filters");
	await expect(
		page.getByRole("button", { name: "Compare Quiet market" }),
	).toBeDisabled();
	await page.setViewportSize({ width: 320, height: 800 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	await page.route("**/markets/*/insights?*", (r) =>
		r.fulfill({
			json: {
				asOf,
				end: asOf,
				anchored: false,
				seconds: 3600,
				count: 168,
				series: [0, 2, 1].map((i) => ({ ...markets[i], bars: [] })),
			},
		}),
	);
	const request = page.waitForRequest("**/markets/scan0/insights?*");
	await click("Open Insights (3/3)");
	const params = new URL((await request).url()).searchParams;
	expect(params.getAll("compare")).toEqual(["scan2", "scan1"]);
	expect(params.get("range")).toBe("7d");
	expect(params.get("anchor")).toBe("now");
	await expect(
		page.getByRole("button", { name: "NO", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator(".compareRow")).toHaveCount(3);
});

test("screener saves, restores and deletes private criteria after reload", async ({
	page,
}) => {
	test.setTimeout(100000);
	const { click } = await mockScan(page);
	await page.goto(origin);
	await click("Sign in");
	await page
		.getByPlaceholder("email")
		.fill(crypto.randomUUID() + "@example.org");
	await page.getByPlaceholder("password").fill(crypto.randomUUID());
	await click("Create account");
	await click("Screener");
	await click("NO");
	await click("7d");
	await page.getByPlaceholder("Find a market").fill("Atlas");
	await page.getByLabel("Min shares").fill("95");
	await page.locator(".myScreens summary").click();
	await page.getByLabel("Screen name").fill("My movers");
	await click("Save screen");
	await expect(page.getByText("Screen saved.", { exact: true })).toBeVisible();
	await page.reload();
	await click("Screener");
	await page.locator(".myScreens summary").click();
	await page.setViewportSize({ width: 320, height: 800 });
	await click("My movers");
	await expect(page.getByLabel("Min shares")).toHaveValue("95");
	await expect(page.getByPlaceholder("Find a market")).toHaveValue("Atlas");
	await expect(page.locator(".scanRow")).toHaveCount(1);
	await expect(page.locator(".scanRow dd").first()).toHaveText("65%");
	await expect(
		page.getByRole("button", { name: "7d", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await click("Delete My movers");
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	await click("Cancel");
	await click("Delete My movers");
	await click("Confirm delete");
	await expect(
		page.getByText("Screen deleted.", { exact: true }),
	).toBeVisible();
	await expect(page.locator(".storedScan")).toHaveCount(0);
});

test("screener downloads sorted filtered NO prices and closing reminders", async ({
	page,
}) => {
	test.setTimeout(80000);
	const { click, asOf } = await mockScan(page);
	await page.clock.setFixedTime(new Date(asOf));
	await page.goto(origin);
	await click("Screener");
	await click("NO");
	await page.getByLabel("Rank by").selectOption("Lowest price");
	await page.getByLabel("Price move").selectOption("Falling");
	const save = async (label: string) => {
		const ready = page.waitForEvent("download");
		await click(label);
		const file = await ready;
		return readFile(await file.path(), "utf8");
	};
	const lines = (await save("Export CSV")).trim().split("\r\n");
	expect(lines).toHaveLength(3);
	expect(lines[1]).toContain('"Harbor election"');
	expect(lines[1]).toContain(",24h,NO,50,40,-10,35,70,90,3");
	expect(lines[2]).toContain('"Lunar launch"');
	await page.getByLabel("Reminder").selectOption("60");
	const calendar = await save("Calendar (.ics)");
	expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(2);
	expect(calendar.match(/TRIGGER:-PT60M/g)).toHaveLength(2);
	expect(calendar).not.toContain("Atlas cup");
	await expect(
		page.getByText(/Calendar file includes 2 deadlines and 2 reminders/),
	).toBeVisible();
	await page.getByPlaceholder("Find a market").fill("missing");
	await expect(
		page.getByRole("button", { name: "Export CSV", exact: true }),
	).toBeDisabled();
	await expect(
		page.getByRole("button", { name: "Calendar (.ics)" }),
	).toBeDisabled();
});
