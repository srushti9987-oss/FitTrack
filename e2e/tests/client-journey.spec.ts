import { expect, test } from "@playwright/test";
import { PASSWORD, uiLogin, uniqueEmail } from "./helpers";

test("client: register -> Today's workout -> save -> PR on Progress -> logout -> protected redirect -> login", async ({ page }) => {
  const email = uniqueEmail("client");

  // Logged out: a protected page sends you to login.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);

  // Register through the real form.
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Eve Client");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/(dashboard|profile)/, { timeout: 15_000 });

  // Today's workout: recommendations come with an explanation and the data behind it.
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Today's workout" })).toBeVisible();
  await expect(page.getByText("Data behind this").first()).toBeVisible();

  // Fill any blank weights (first-time exercises have none) and save from this screen.
  const weightInputs = page.locator('fieldset[aria-label^="Log "] label:has-text("Kg") input');
  for (let i = 0, n = await weightInputs.count(); i < n; i++) if (!(await weightInputs.nth(i).inputValue())) await weightInputs.nth(i).fill("30");
  await page.getByRole("button", { name: "Save today's workout" }).click();

  // A first workout creates personal records, visible on Progress.
  await page.goto("/progress");
  const records = page.locator("div", { has: page.getByRole("heading", { name: "Personal records" }) }).last();
  await expect(records.getByText(/kg ×/).first()).toBeVisible({ timeout: 15_000 });

  // Logout ends the server session: /auth/me is 401 and protected pages redirect.
  await page.getByRole("button", { name: "Log out" }).first().click();
  await expect(page).toHaveURL(/\/(login|$)/, { timeout: 15_000 });
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
  await page.goto("/progress");
  await expect(page).toHaveURL(/\/login/);

  // And the same credentials work again.
  await uiLogin(page, email);
  await expect(page).toHaveURL(/\/(dashboard|profile)/, { timeout: 15_000 });
});
