import test from "node:test";
import assert from "node:assert/strict";
import { lag } from "../packages/contracts/lag";
test("lag counts uncommitted records including missing and large offsets", () => {
	assert.equal(lag("9007199254740995", "0", "9007199254740993"), 2);
	assert.equal(lag("100", "20", "-1"), 80);
	assert.equal(lag("9", "0", "10"), 0);
});
