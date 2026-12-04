# Authentication

- Email + password (bcrypt), JWT in an HttpOnly `ft_token` cookie backed by a revocable `sessions` row.
- Forgot/reset password: single-use, 1-hour, sha256-hashed tokens; every session is revoked on reset; responses never reveal whether an email exists.
- Local development has no mail provider: with `EMAIL_TRANSPORT=dev` the forgot-password page says so and offers the captured link (loopback-only `/api/dev/outbox`). Production refuses `dev`.

## Continue with Google
Authorization-code flow with `state`, `nonce` and PKCE (S256) held in a signed 10-minute HttpOnly cookie. The server exchanges the code with Google, validates `iss`, `aud`, `exp`, `nonce` and `email_verified`, and ignores anything the browser says about the profile. A verified Google email links to the existing account with that email (no duplicates); otherwise a verified account is created. The normal session cookie is then issued, so Google users have identical authorization.

Required env vars: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, optional `GOOGLE_REDIRECT_URI` (default `<WEB_ORIGIN>/api/auth/google/callback` — register this exact URL in Google Cloud Console). The button only appears when both are set.

Status: logic is covered by tests using a stand-in Google client. It has NOT been exercised against real Google credentials.

## Operational notes
- Cookies: `HttpOnly`, `SameSite=Lax`, `Secure` by default in production (`COOKIE_SECURE` overrides).
- Logs record method, path and status only; headers (cookies, Authorization) and query strings (OAuth code/state) are never logged.
- Rate limiting is per IP; set `TRUST_PROXY` to the number of proxies in front of the API (see DEPLOYMENT.md).
