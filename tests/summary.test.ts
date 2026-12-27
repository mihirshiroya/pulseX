import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../apps/api/summary";
test("model accepts valid references and falls back on missing or invalid citations and outages", async () => {
	const facts = {
		title: "Mission",
		rule: "By March",
		evidence: null,
		trade: { seq: 3, price: 60 },
	};
	for (const text of ["Mission [1] at 60 [2]", "No citation", "Wrong [3]"]) {
		const value = await summarize(facts, "test", async () =>
			Response.json({ output: [{ content: [{ type: "output_text", text }] }] }),
		);
		assert.equal(value.mode, text.includes("[1]") ? "model" : "stored");
	}
	const offline = await summarize(facts, "test", async () => {
		throw Error("offline");
	});
	assert.equal(offline.mode, "stored");
	assert.equal(offline.sources.length, 2);
});
