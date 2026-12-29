import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { pool, tx } from "../../packages/db";
import {
	orders,
	directions,
	deadlines,
} from "../../packages/contracts/screener";

const price = z.int().min(0).max(100);
const input = z.strictObject({
	name: z.string().trim().min(1).max(48),
	criteria: z
		.strictObject({
			range: z.enum(["1h", "24h", "7d"]),
			side: z.enum(["YES", "NO"]),
			query: z.string().max(160),
			order: z.enum(orders),
			direction: z.enum(directions),
			deadline: z.enum(deadlines),
			savedOnly: z.boolean(),
			min: price,
			max: price,
			volume: z.int().min(0).max(999999999),
		})
		.refine((c) => c.min <= c.max),
});
export function savedScreens(api: Express, auth: RequestHandler) {
	api.use("/me/screens", auth, (_, res, next) => {
		res.set("Cache-Control", "private, no-store");
		next();
	});
	api.get("/me/screens", async (_, res) => {
		const { rows } = await pool.query(
			"select id,name,criteria from saved_screens where userid=$1 order by lower(name)",
			[res.locals.id],
		);
		res.json(rows);
	});
	api.post("/me/screens", async (req, res) => {
		const { name, criteria } = input.parse(req.body);
		const id = res.locals.id;
		const saved = await tx(async (c) => {
			// Serialize concurrent creates for one account before counting its screens.
			await c.query("select id from users where id=$1 for update", [id]);
			const { rows } = await c.query(
				`insert into saved_screens(userid,name,criteria)
 select $1,$2,$3 where (select count(*) from saved_screens where userid=$1)<20
 on conflict do nothing returning id,name,criteria`,
				[id, name, criteria],
			);
			return rows[0];
		});
		if (!saved) {
			res
				.status(409)
				.json({ error: "Use a unique name and keep up to 20 screens." });
			return;
		}
		res.status(201).json(saved);
	});
	api.delete("/me/screens/:id", async (req, res) => {
		const id = z.uuid().parse(req.params.id);
		const { rowCount } = await pool.query(
			"delete from saved_screens where id=$1 and userid=$2",
			[id, res.locals.id],
		);
		if (!rowCount) {
			res.sendStatus(404);
			return;
		}
		res.json({ deleted: true });
	});
}
