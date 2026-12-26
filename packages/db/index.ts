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
	const ids = [from, to].sort();
	await c.query(
		"insert into accounts select unnest($1::text[]) on conflict do nothing",
		[ids],
	);
	const { rows } = await c.query(
		"select * from accounts where id=any($1) order by id for update",
		[ids],
	);
	if (
		from !== "issuer" &&
		BigInt(rows.find((r) => r.id === from).balance) < BigInt(n)
	)
		throw Error("insufficient credits");
	await c.query(
		"update accounts set balance=balance+case when id=$1 then -$3::bigint else $3::bigint end where id in ($1,$2)",
		[from, to, n],
	);
	await c.query(
		"insert into ledger(tx,account,amount,reason) values($1,$2,-$4::bigint,$5),($1,$3,$4::bigint,$5)",
		[crypto.randomUUID(), from, to, n, reason],
	);
}
