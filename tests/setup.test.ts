import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
test("workspace packages", () => {
	for (const name of [
		"apps/web",
		"apps/ai",
		"apps/engine",
		"apps/api",
		"apps/realtime",
		"apps/worker",
		"packages/db",
		"packages/contracts",
	])
		assert.ok(existsSync(name + "/package.json"));
});
