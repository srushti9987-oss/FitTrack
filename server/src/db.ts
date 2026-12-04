import fs from "node:fs";
import path from "node:path";
import pg from "pg";

export interface Queryable { query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }>; }
export interface Db extends Queryable { connect(): Promise<Queryable & { release(): void }>; }

/** DATE columns come back as Date objects in some drivers; always normalise to "YYYY-MM-DD". */
export const ds = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);

export function createPool(url: string): Db {
  pg.types.setTypeParser(1082, (v) => v);              // DATE -> string
  pg.types.setTypeParser(1700, (v) => parseFloat(v));  // NUMERIC -> number
  pg.types.setTypeParser(20, (v) => parseInt(v, 10));  // BIGINT (COUNT) -> number
  return new pg.Pool({ connectionString: url, max: 10 }) as unknown as Db;
}

/** Runs fn inside BEGIN/COMMIT. Any thrown error rolls everything back. */
export async function withTx<T>(pool: Db, fn: (db: Queryable) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** Minimal migration runner: applies migrations/*.sql in order, once each. */
export async function migrate(db: Queryable, dir = path.join(__dirname, "..", "migrations"), transform: (sql: string) => string = (s) => s): Promise<void> {
  await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT now())");
  const done = new Set((await db.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    await db.query(transform(fs.readFileSync(path.join(dir, file), "utf8")));
    await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
  }
}
