import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const WEB = process.env.WEB_URL ?? "http://localhost:3000";
export const API = process.env.API_URL ?? "http://localhost:4000";
export const PASSWORD = "Lift-Heavy42";
const ORIGIN = { Origin: WEB }; // the API's CSRF check requires an allowed Origin on state-changing calls

export const uniqueEmail = (p: string) => `${p}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@e2e.test`;

/** Registers through the API in a fresh request context (own cookie jar) and verifies the email via the dev outbox. */
export async function apiUser(request: APIRequestContext, name: string, email: string, accountType: "user" | "trainer" = "user") {
  const reg = await request.post(`${API}/api/auth/register`, { headers: ORIGIN, data: { name, email, password: PASSWORD, confirmPassword: PASSWORD, accountType } });
  expect(reg.status(), await reg.text()).toBe(201);
  await verifyEmail(request, email);
  return { email, name, password: PASSWORD };
}

export async function latestMailText(request: APIRequestContext, to: string): Promise<string> {
  const res = await request.get(`${API}/api/dev/outbox`);
  expect(res.ok(), "dev outbox must be available (EMAIL_TRANSPORT=dev, not production)").toBeTruthy();
  const mail = [...(await res.json()).emails].reverse().find((m: { to: string }) => m.to === to);
  if (!mail) throw new Error(`no email captured for ${to}`);
  return mail.text as string;
}
export async function verifyEmail(request: APIRequestContext, email: string) {
  const token = (await latestMailText(request, email)).match(/token=([A-Za-z0-9_-]+)/)?.[1];
  expect(token, "verification token in mail").toBeTruthy();
  const r = await request.post(`${API}/api/auth/verify-email`, { headers: ORIGIN, data: { token } });
  expect(r.status(), await r.text()).toBe(200);
}

export async function uiLogin(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /log in|sign in/i }).click();
}

/** Same-origin API call using the page's own session cookie (through the Next.js rewrite). */
export async function pageApi(page: Page, method: "GET" | "POST" | "PUT" | "DELETE", path: string, data?: unknown) {
  return page.request.fetch(`${WEB}/api${path}`, { method, headers: ORIGIN, data });
}
