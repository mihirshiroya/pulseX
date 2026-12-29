import { readFileSync } from "node:fs";
import { tx } from "./index";
tx(async (c) => {
	await c.query("select pg_advisory_xact_lock(123)");
	await c.query("create table if not exists migrations(id text primary key)");
	for (const id of [
		"001",
		"002",
		"003",
		"004",
		"005",
		"006",
		"007",
		"008",
		"009",
		"010",
		"011",
		"012",
		"013",
		"014",
		"015",
	]) {
		if (
			(
				await c.query(
					"insert into migrations values($1) on conflict do nothing",
					[id],
				)
			).rowCount
		)
			await c.query(
				readFileSync(
					__dirname + "/migrations/" + id + "/migration.sql",
					"utf8",
				),
			);
	}
});
