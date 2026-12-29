import { savedScreens } from "./saved-screens";
import { screener } from "./screener";
import { insights } from "./insights";
import { forecasts } from "./forecasts";
import { observeLag } from "../../packages/contracts/lag";
import { instrument } from "../../packages/contracts/metrics";
import { risk } from "./risk";
import { analytics } from "./analytics";
import { snapshot } from "../realtime/snapshot";
import { resolve } from "../worker/settle";
import { routes } from "./orders";
import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import express, {
	type Express,
	type RequestHandler,
	type ErrorRequestHandler,
} from "express";
import { rateLimit } from "express-rate-limit";
import { createHash, createSecretKey, randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import argon from "argon2";
import { z } from "zod";
import { pool, tx, postTransaction } from "../../packages/db";
@Module({})
class App {}
const secret = createSecretKey(
	Buffer.from(process.env.JWT_SECRET || randomBytes(32).toString("hex")),
);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const auth: RequestHandler = (req, res, next) => {
	try {
		res.locals.id = (
			jwt.verify(req.headers.authorization?.slice(7) || "", secret, {
				algorithms: ["HS256"],
			}) as jwt.JwtPayload
		).sub;
		if (!res.locals.id) throw Error();
		next();
	} catch {
		res.sendStatus(401);
	}
};
const credentials = z.object({
	email: z.email().toLowerCase(),
	password: z.string().min(10).max(128),
});
const market = z.object({
	title: z.string().trim().min(4).max(160),
	rule: z.string().trim().min(4).max(500),
	closes: z.iso.datetime(),
});
async function verifyGoogle(idToken: string, audience: string) {
	return (
		await new OAuth2Client().verifyIdToken({ idToken, audience })
	).getPayload();
}
export async function create(verify = verifyGoogle) {
	const app = await NestFactory.create(App, { logger: false });
	const api: Express = app.getHttpAdapter().getInstance();
	api.use(express.json({ limit: "16kb" }));
	api.use("/auth", rateLimit({ limit: 30, windowMs: 60000 }));
	api.get("/auth/config", (_, res) => {
		res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null });
	});
	api.post("/auth/logout", async (req, res) => {
		const cookie =
			req.headers.cookie?.match(/(?:^|; )refresh=([a-f0-9]+)/)?.[1] || "";
		await pool.query("delete from sessions where hash=$1", [hash(cookie)]);
		res.clearCookie("refresh", { path: "/auth" }).json({});
	});
	api.post("/auth/:method", async (req, res) => {
		const method = req.params.method;
		const token = randomBytes(32).toString("hex");
		const google =
			method === "google" && process.env.GOOGLE_CLIENT_ID
				? await verify(
						z.string().min(1).parse(req.body.credential),
						process.env.GOOGLE_CLIENT_ID,
					)
				: undefined;
		if (
			method === "google" &&
			(!google?.email_verified || !google.email || !google.sub)
		)
			throw Error();
		const user = await tx(async (c) => {
			let id: string;
			if (method === "refresh") {
				const cookie =
					req.headers.cookie?.match(/(?:^|; )refresh=([a-f0-9]+)/)?.[1] || "";
				id = (
					await c.query(
						"delete from sessions where hash=$1 and expires>now() returning userid",
						[hash(cookie)],
					)
				).rows[0]?.userid;
			} else {
				let email: string,
					password: string | null = null;
				if (google?.email) {
					email = google.email.toLowerCase();
				} else {
					const input = credentials.parse(req.body);
					email = input.email;
					if (method === "register")
						password = await argon.hash(input.password);
					else if (method !== "login") throw Error();
				}
				const existing = (
					await c.query("select * from users where email=$1", [email])
				).rows[0];
				if (method === "login") {
					if (
						!existing?.password ||
						!(await argon.verify(existing.password, req.body.password))
					)
						throw Error();
					id = existing.id;
				} else if (method === "google" && existing) {
					if (existing.password || existing.google_sub !== google?.sub)
						throw Error();
					id = existing.id;
				} else {
					id = (
						await c.query(
							"insert into users(email,password,google_sub) values($1,$2,$3) returning id",
							[email, password, google?.sub],
						)
					).rows[0].id;
					await postTransaction(c, "issuer", id, 10000, "signup");
				}
			}
			if (!id) throw Error();
			await c.query(
				"insert into sessions values($1,$2,now()+interval '7 days')",
				[hash(token), id],
			);
			return (
				await c.query("select id,email,role from users where id=$1", [id])
			).rows[0];
		});
		res.cookie("refresh", token, {
			httpOnly: true,
			sameSite: "strict",
			secure: process.env.NODE_ENV === "production",
			path: "/auth",
			maxAge: 604800000,
		});
		res.json({
			...user,
			token: jwt.sign({ sub: user.id }, secret, { expiresIn: "10m" }),
		});
	});
	api.get("/markets", async (_, res) => {
		res.json(
			(
				await pool.query(
					"select * from markets where status!='draft' order by (status='active') desc,title",
				)
			).rows,
		);
	});
	api.get("/markets/:id", async (req, res) => {
		const m = (
			await pool.query(
				"select * from markets where id=$1 and status!='draft'",
				[req.params.id],
			)
		).rows[0];
		res.status(m ? 200 : 404).json(m || {});
	});
	api.use("/admin", auth, async (_, res, next) => {
		if (
			(await pool.query("select role from users where id=$1", [res.locals.id]))
				.rows[0]?.role !== "admin"
		) {
			res.sendStatus(403);
			return;
		}
		next();
	});
	api.get("/admin/audit", async (_, res) => {
		res.json(
			(await pool.query("select * from audit order by id desc limit 100")).rows,
		);
	});
	api.get("/admin/markets", async (_, res) => {
		res.json((await pool.query("select * from markets")).rows);
	});
	api.post(
		["/admin/markets", "/admin/markets/:id/:action"],
		async (req, res) => {
			const { id, action } = req.params as Record<string, string>;
			const result = await tx(async (c) => {
				let row: Record<string, unknown> | undefined;
				if (action === "delete") {
					row = (
						await c.query(
							"delete from markets where id=$1 and status='draft' returning *",
							[id],
						)
					).rows[0];
				} else if (action === "resolve")
					row = await resolve(c, id, req.body.outcome, req.body.evidence);
				else if (!id || action === "edit") {
					const m = market.parse(req.body);
					row = (
						await c.query(
							id
								? "update markets set title=$1,rule=$2,closes=$3 where id=$4 and status='draft' returning *"
								: "insert into markets(title,rule,closes) values($1,$2,$3) returning *",
							[m.title, m.rule, m.closes, ...(id ? [id] : [])],
						)
					).rows[0];
				} else {
					const states = new Map<string, [string[], string]>([
						["publish", [["draft", "paused"], "active"]],
						["pause", [["active"], "paused"]],
						["close", [["active", "paused"], "closed"]],
					]);
					const transition = states.get(action);
					if (!transition) throw Error();
					row = (
						await c.query(
							"update markets set status=$1 where id=$2 and status=any($3) and ($1!='active' or closes>now()) returning *",
							[transition[1], id, transition[0]],
						)
					).rows[0];
				}
				if (!row) throw Error();
				await c.query(
					"insert into outbox(market,topic,payload) values($1,$2,$3)",
					[
						row.id,
						action === "close" ? "order.commands" : "market.events",
						action === "close"
							? { type: "CloseMarket" }
							: { ...row, action: action || "create" },
					],
				);
				await c.query(
					"insert into audit(actor,action,details) values($1,$2,$3)",
					[res.locals.id, action || "create", row],
				);
				return row;
			});
			res.json(result);
		},
	);
	routes(api, auth);
	analytics(api, auth);
	insights(api);
	screener(api);
	savedScreens(api, auth);
	forecasts(api, auth);
	risk(api);
	api.get("/markets/:id/snapshot", async (req, res) => {
		res.json(await snapshot(req.params.id));
	});
	api.get("/me/portfolio", auth, async (_, res) => {
		const id = res.locals.id;
		const query = async (sql: string) => (await pool.query(sql, [id])).rows;
		res.json({
			id,
			balance: (await query("select balance from accounts where id=$1"))[0]
				.balance,
			positions: await query(
				"select * from positions where userid=$1 and qty>0",
			),
			orders: await query(
				"select * from orders where userid=$1 order by (status in ('pending','open')) desc, accepted_at desc nulls last limit 100",
			),
		});
	});
	api.get("/me/ledger", auth, async (_, res) => {
		res.json(
			(
				await pool.query(
					"select * from ledger where account=$1 order by at desc limit 100",
					[res.locals.id],
				)
			).rows,
		);
	});
	const errors: ErrorRequestHandler = (err, _req, res, _next) => {
		res.status(400).json({
			error:
				err.message === "insufficient credits"
					? err.message
					: "Invalid request or state",
		});
	};
	api.use(errors);
	await app.init();
	return app;
}
if (require.main === module) observeLag(instrument(9464));
if (require.main === module)
	create().then((app) => app.listen(4000, "127.0.0.1"));
