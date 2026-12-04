import type { Queryable } from "../db";
import type { Role } from "../types";

const PUBLIC = "id, email, name, role, email_verified_at";
export const publicUser = (r: any) => r && ({ id: r.id, email: r.email, name: r.name, role: r.role as Role, emailVerified: !!r.email_verified_at });

export const usersRepo = {
  findByEmail: async (db: Queryable, email: string) => (await db.query(`SELECT ${PUBLIC}, password_hash FROM users WHERE email = $1`, [email])).rows[0],
  findById: async (db: Queryable, id: number) => (await db.query(`SELECT ${PUBLIC} FROM users WHERE id = $1`, [id])).rows[0],
  findWithHash: async (db: Queryable, id: number) => (await db.query(`SELECT ${PUBLIC}, password_hash FROM users WHERE id = $1`, [id])).rows[0],
  create: async (db: Queryable, name: string, email: string, hash: string, role: Role = "user", verified = false) =>
    (await db.query(`INSERT INTO users (name, email, password_hash, role, email_verified_at) VALUES ($1,$2,$3,$4,${verified ? "now()" : "NULL"}) RETURNING ${PUBLIC}`, [name, email, hash, role])).rows[0],
  list: async (db: Queryable, limit: number, offset: number) =>
    (await db.query(`SELECT ${PUBLIC}, created_at, last_login_at FROM users ORDER BY id LIMIT $1 OFFSET $2`, [limit, offset])).rows,
  count: async (db: Queryable) => Number((await db.query("SELECT COUNT(*) AS n FROM users")).rows[0].n),
  setRole: async (db: Queryable, id: number, role: Role) => (await db.query(`UPDATE users SET role = $1 WHERE id = $2`, [role, id])).rowCount ?? 0,
  markVerified: (db: Queryable, id: number) => db.query("UPDATE users SET email_verified_at = now() WHERE id = $1 AND email_verified_at IS NULL", [id]),
  touchLogin: (db: Queryable, id: number) => db.query("UPDATE users SET last_login_at = now() WHERE id = $1", [id]),
  setPassword: (db: Queryable, id: number, hash: string) => db.query("UPDATE users SET password_hash = $2, password_changed_at = now() WHERE id = $1", [id, hash]),
  setEmail: (db: Queryable, id: number, email: string) => db.query("UPDATE users SET email = $2, email_verified_at = now() WHERE id = $1", [id, email]),
  remove: async (db: Queryable, id: number) => (await db.query("DELETE FROM users WHERE id = $1", [id])).rowCount ?? 0,
};
