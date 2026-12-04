import { expect, test } from "@playwright/test";
import { API, WEB, apiUser, latestMailText, pageApi, uiLogin, uniqueEmail } from "./helpers";

test("trainer invites -> client accepts -> trainer assigns plan -> client sees it; outsiders are blocked", async ({ browser, playwright }) => {
  const api = await playwright.request.newContext();
  const trainerEmail = uniqueEmail("trainer"), clientEmail = uniqueEmail("trainee"), outsiderEmail = uniqueEmail("outsider");
  await apiUser(await playwright.request.newContext(), "Tess Trainer", trainerEmail, "trainer");
  await apiUser(await playwright.request.newContext(), "Tara Trainee", clientEmail);
  await apiUser(await playwright.request.newContext(), "Otto Outsider", outsiderEmail);

  // ---- trainer: create a template (API; the plan builder UI is not what this test is about) and invite through the UI ----
  const trainerCtx = await browser.newContext(); const tp = await trainerCtx.newPage();
  await uiLogin(tp, trainerEmail);
  await expect(tp).toHaveURL(/\/trainer|\/dashboard/, { timeout: 15_000 });
  const exercises = await (await pageApi(tp, "GET", "/exercises")).json();
  const list = Array.isArray(exercises) ? exercises : exercises.items;
  const planName = `E2E Strength ${Date.now().toString(36)}`;
  const created = await pageApi(tp, "POST", "/trainer/plans", { name: planName, description: "", days: [{ name: "Day A", exercises: [{ exerciseId: list[0].id, sets: 3, reps: 8, weightKg: 40, restSec: 90, instructions: "" }] }] });
  expect(created.status(), await created.text()).toBe(201);

  await tp.goto("/trainer/clients");
  await tp.getByRole("button", { name: "Invite client" }).first().click();
  await tp.getByLabel("Client email").fill(clientEmail);
  await tp.getByRole("button", { name: "Send invitation" }).click();
  await expect(tp.getByText(/Invitation sent/)).toBeVisible();

  // ---- client: accept through the emailed link ----
  const link = (await latestMailText(api, clientEmail)).match(/(\/invite\?token=[A-Za-z0-9_-]+)/)?.[1];
  expect(link, "invite link in email").toBeTruthy();
  const clientCtx = await browser.newContext(); const cp = await clientCtx.newPage();
  await uiLogin(cp, clientEmail);
  await expect(cp).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  await cp.goto(link!);
  await cp.getByRole("button", { name: "Accept invitation" }).click();
  await expect(cp.getByText("You're connected")).toBeVisible();

  // ---- trainer: open the client and assign the plan through the UI ----
  await tp.goto("/trainer/clients");
  await tp.getByRole("link", { name: /Tara Trainee/ }).first().click();
  await expect(tp.getByRole("heading", { name: "Tara Trainee" })).toBeVisible();
  await tp.getByRole("button", { name: "Assign plan" }).click();
  await tp.getByLabel("Plan template").selectOption({ label: planName });
  await tp.getByRole("button", { name: /^Assign to/ }).click();
  await expect(tp.getByText(/Plan assigned/)).toBeVisible();
  const clientId = Number(tp.url().split("/").pop());

  // ---- client: sees the assigned plan ----
  const mine = await (await pageApi(cp, "GET", "/plans/assigned")).json();
  expect(JSON.stringify(mine)).toContain(planName);

  // ---- isolation: an unrelated user and the client themself cannot use trainer endpoints for this client ----
  const outCtx = await browser.newContext(); const op = await outCtx.newPage();
  await uiLogin(op, outsiderEmail);
  await expect(op).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  expect((await pageApi(op, "GET", `/trainer/clients/${clientId}`)).status()).toBe(403); // not a trainer
  expect((await pageApi(cp, "GET", `/trainer/clients/${clientId}/workouts`)).status()).toBe(403); // client is not a trainer
  expect(JSON.stringify(await (await pageApi(op, "GET", "/plans/assigned")).json())).not.toContain(planName); // other users never see the plan
  void API; void WEB;
});
