# Deployment

Target: web on Vercel, API on Render / Railway / AWS (any Node 20 host or Docker), database on Neon PostgreSQL.

> The deployment steps below follow from the code and configuration, but no live deployment was performed from the development environment. Treat the first deploy as the real test and check the "After deploying" list.

## 1. Database (Neon)

1. Use the Neon connection string with `?sslmode=require` as `DATABASE_URL`.
2. The API applies pending migrations (`server/migrations/*.sql`) and seeds the exercise catalogue on start. Migrations are additive and forward-only. Back up (Neon branch/snapshot) before the first deploy that applies a new migration; **005 only creates `oauth_identities`**.
3. Never point test runs at this database.

## 2. API (Render / Railway / AWS)

Build: `npm ci && npm run build` in `server/` (or use `server/Dockerfile`). Start: `npm start` (`node dist/server.js`). Health check path: `/health`. Run **one instance** (the migration runner has no lock).

| Variable | Required | Value |
|---|---|---|
| `NODE_ENV` | yes | `production` |
| `DATABASE_URL` | yes | Neon string, `?sslmode=require` |
| `JWT_SECRET` | yes | random, 32+ characters (the API refuses to start otherwise) |
| `WEB_ORIGIN` | yes | exact public web URL, e.g. `https://fittrack.vercel.app` (CSRF allowlist and links in emails; comma-separated for several) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | yes | production refuses the dev mailer and refuses to start without `SMTP_HOST`. Any SMTP provider works (Brevo, Resend SMTP, SES, Gmail app password) |
| `EMAIL_FROM` | recommended | sender address allowed by the SMTP provider |
| `TRUST_PROXY` | recommended | `2` for Vercel → Render (see below); `1` if the API is reached directly |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | optional | creates an admin on start |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional | enables Google sign-in |
| `GOOGLE_REDIRECT_URI` | optional | defaults to `<WEB_ORIGIN>/api/auth/google/callback`; register exactly this in Google Cloud Console |
| `COOKIE_SECURE` | no | defaults to `true` in production |
| `PORT`, `LOG_LEVEL` | no | host usually injects `PORT` |

## 3. Web (Vercel)

Root directory `web/`, framework Next.js. Set **`API_URL`** to the API's public URL (e.g. `https://fittrack-api.onrender.com`) **before the build**: it is baked into the `/api/*` rewrite, so changing it requires a redeploy. No other variables are needed. Because the browser only calls the web origin, the session cookie is first-party and no CORS setting is needed.

## 4. Reverse proxies and rate limiting

Rate limits are keyed by `req.ip`. With Vercel in front of Render there are two proxy hops; with `TRUST_PROXY=1` the API would see Vercel's address for everyone and all users would share one limit bucket. Set `TRUST_PROXY=2` for that topology. This follows from how `X-Forwarded-For` is built, but verify it after deploying (see below).

## After deploying: checklist

1. `GET <api>/health` returns `{"status":"ok"}`.
2. Register, log out, log in; the cookie `ft_token` is `HttpOnly; Secure; SameSite=Lax`.
3. Request a password reset: the email arrives and the link opens `/reset-password`.
4. Log in from two different networks/devices and confirm one user's failed attempts do not lock out the other (validates `TRUST_PROXY`).
5. If Google is enabled: complete a real sign-in; the redirect URI in Google Cloud must match exactly.
6. Open `/docs` only if you want public API docs (it is enabled in production).

## Docker

`server/Dockerfile` and `web/Dockerfile` build production images (the web image bakes `API_URL` as a build arg). `docker-compose.yml` is a **local demo** stack (API in development mode with in-memory email, plain-HTTP cookies); it is not a production configuration. The images and compose file were not built or run in the development environment.

## What must never run against production
- `npm run seed:demo` (demo users with a published password). It refuses `NODE_ENV=production` and remote hosts by default; do not override that for a real database.
- The e2e suite and `E2E_AUTH_LIMIT` / `E2E_MAIL_LIMIT` (ignored when `NODE_ENV=production`, but do not set them there anyway).
