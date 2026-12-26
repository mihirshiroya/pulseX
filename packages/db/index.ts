import { Pool, type PoolClient } from "pg";
export const url =
	process.env.DATABASE_URL || "postgresql://pulse:dev@127.0.0.1:5432/pulse";
export const pool = new Pool({ connectionString: url, allowExitOnIdle: true });
export async function tx<T>(fn: (c: PoolClient) => Promise<T>) {
	const c = await pool.connect();
	try {
		await c.query("BEGIN");
		const result = await fn(c);
		await c.query("COMMIT");
		return result;
	} catch (error) {
		await c.query("ROLLBACK");
		throw error;
	} finally {
		c.release();
	}
}
export async function postTransaction(
	c: PoolClient,
	from: string,
	to: string,
	n: number,
	reason: string,
) {
	if (!Number.isSafeInteger(n) || n <= 0 || from === to)
		throw Error("invalid transfer");
	await c.query("select post_transaction($1,$2,$3,$4)", [from, to, n, reason]);
}
