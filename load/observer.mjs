import { chromium } from "@playwright/test";

// Use the same market as socket zero. Record each distinct DOM execution once,
// including multiple trades coalesced into a single book update.
export async function observe(title) {
	const browser = await chromium.launch({
		executablePath: process.env.CHROMIUM,
	});
	try {
		const page = await browser.newPage();
		await page.goto("http://127.0.0.1:3000");
		await page.getByLabel("Search markets").fill(title);
		await page.getByText(title, { exact: true }).first().click();
		await page.getByRole("heading", { name: title }).waitFor();
		await page.getByText(/Live · Simulated/).waitFor();
		await page.evaluate(() => {
			const seen = new Set();
			window.timings = [];
			new MutationObserver(() => {
				for (const node of document.querySelectorAll("[data-execution]")) {
					const { seq, execution } = node.dataset;
					if (seen.has(seq)) continue;
					seen.add(seq);
					const start = Date.parse(execution);
					requestAnimationFrame(() =>
						requestAnimationFrame(() => {
							if (node.isConnected && node.dataset.seq === seq)
								window.timings.push(Date.now() - start);
						}),
					);
				}
			}).observe(document.body, { childList: true, subtree: true });
		});
		return {
			samples: () => page.evaluate(() => window.timings),
			close: () => browser.close(),
		};
	} catch (error) {
		await browser.close();
		throw error;
	}
}
