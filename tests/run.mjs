import { spawnSync } from "node:child_process";
import pg from "pg";
const schema = "test_" + crypto.randomUUID().replaceAll("-", "");
const connectionString =
	process.env.TEST_DATABASE_URL ||
	"postgresql://pulse:dev@127.0.0.1:5432/pulse";
const db = new pg.Client({ connectionString });
await db.connect();
await db.query("create schema " + schema);
try {
	for (const args of [
		["packages/db/migrate.ts"],
		["--test", "tests/*.test.ts"],
	]) {
		const result = spawnSync("tsx", args, {
			stdio: "inherit",
			env: {
				...process.env,
				DATABASE_URL: connectionString,
				PGOPTIONS: "-c search_path=" + schema,
			},
		});
		if (result.status !== 0) {
			process.exitCode = 1;
			break;
		}
	}
} finally {
	await db.query("drop schema " + schema + " cascade");
	await db.end();
}
