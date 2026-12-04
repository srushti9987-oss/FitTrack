import type { Queryable } from "../db";

export const oauthRepo = {
  find: async (db: Queryable, provider: string, subject: string) =>
    (await db.query("SELECT user_id FROM oauth_identities WHERE provider = $1 AND provider_user_id = $2", [provider, subject])).rows[0],
  link: (db: Queryable, userId: number, provider: string, subject: string, email: string) =>
    db.query("INSERT INTO oauth_identities (user_id, provider, provider_user_id, email, last_login_at) VALUES ($1,$2,$3,$4, now()) ON CONFLICT DO NOTHING", [userId, provider, subject, email]),
  touch: (db: Queryable, provider: string, subject: string) =>
    db.query("UPDATE oauth_identities SET last_login_at = now() WHERE provider = $1 AND provider_user_id = $2", [provider, subject]),
};
