# Resume, LinkedIn and portfolio text for FitTrack

Use only what you can defend in an interview. Fill the bracketed items **only after you have verified them**.

## Resume bullets (pick 3–4)

**FitTrack | Next.js, Express, PostgreSQL, TypeScript** | [GitHub link] | [live link, only after deploy]
- Built a full-stack adaptive strength tracker (Next.js 14, Express, PostgreSQL) with a deterministic progressive-overload engine that returns a plain-language reason and supporting data for every recommendation (no LLM).
- Implemented secure auth: bcrypt, HttpOnly cookie sessions backed by a revocable `sessions` table, CSRF defence (Origin allowlist + Fetch Metadata), hashed single-use reset tokens, rate limiting, and Google OIDC with JWKS signature verification.
- Designed a trainer–client workflow (email invites, accept/decline/revoke, plan assignment, notes) with server-side ACTIVE-relationship checks on every client-data route and cross-user isolation tests.
- Wrote 184 automated tests that run on both in-memory and real PostgreSQL 16, plus Playwright end-to-end journeys; PRs are recalculated transactionally on every workout create, edit and delete.

Shorter version (one line each, if space is tight):
- Adaptive strength tracker with explainable (non-LLM) recommendations, PR tracking, and trainer–client plans; Next.js, Express, PostgreSQL.
- Revocable cookie sessions, CSRF protection, user-scoped data access; 184 backend tests on pg-mem and real Postgres, plus Playwright e2e.

## Do not write
- "Deployed" or a live link before it works from a different device.
- "Google login in production" or "email delivery" before testing with real credentials.
- "AI-powered". The engine is rules-based; say "explainable rules-based recommendations".
- Any user numbers, ratings or traffic. There are none.

## LinkedIn "About"/project blurb
I built FitTrack, a full-stack fitness tracker, to practise production-style backend work: layered architecture (routes → controllers → services → repositories), revocable sessions, ownership checks, forward-only SQL migrations and a test suite that runs on real PostgreSQL. The recommendation engine is deliberately rule-based so every suggestion can be explained from the user's own logged data.

## GitHub repo checklist
- Repo description: "Adaptive strength-training tracker. Next.js + Express + PostgreSQL + TypeScript."
- Topics: nextjs, express, postgresql, typescript, playwright, fitness.
- Pin the repo. README top shows screenshots (already included).
- Confirm no `.env` committed: `git log -p | grep -i "JWT_SECRET="` should only show `.env.example` placeholders.
- Add the live URL and CI badge only after they work.

## Interview prep order
1. `docs/INTERVIEW-GUIDE.md` (60-second pitch, 3-minute demo, Q&A).
2. Run `npm run seed:demo` and click the demo yourself twice.
3. Be able to explain, without notes: cookie sessions vs localStorage JWT, how CSRF is handled, how PRs are recalculated, and how a trainer is prevented from reading another trainer's client.
