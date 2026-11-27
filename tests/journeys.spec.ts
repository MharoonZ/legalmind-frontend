/**
 * Focused end-to-end journeys on the isolated test backend (temporary SQLite, no email sent).
 * See playwright.journeys.config.ts for how to start it.
 */
import { expect, test, type Page } from "@playwright/test";

const BACKEND = "http://127.0.0.1:8011";
const PASSWORD = "browser-test-password";

async function api(page: Page, path: string, body?: unknown) {
  return page.evaluate(
    async ([path, body]) => {
      const response = await fetch("/api/platform" + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", "X-LegalMind-Client": "web" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, data: await response.json().catch(() => null) };
    },
    [path, body] as const,
  );
}
async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}
async function logout(page: Page) {
  await api(page, "/auth/logout", {});
  await page.context().clearCookies();
}
function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}
const unique = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

test("password reset with an emailed code", async ({ page, request }) => {
  const email = `reset-${unique()}@example.test`;
  await page.goto("/login");
  expect(
    (await api(page, "/auth/register", { name: "Reset Person", email, password: "first-password-1", role: "user" })).status,
  ).toBe(201);
  await logout(page);

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Forgot Password?" })).toBeVisible();
  // Validation before any request is sent.
  await page.getByRole("button", { name: "Send Verification Code" }).click();
  await expect(page.getByText("This field is required.")).toBeVisible();
  await page.locator('input[name="email"]').fill(email);
  await page.getByRole("button", { name: "Send Verification Code" }).click();

  // The address is masked on the verification step.
  await expect(page.getByRole("group", { name: "Verification code" })).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);
  const { otp } = await (await request.get(`${BACKEND}/__test__/otp?email=${encodeURIComponent(email)}`)).json();
  const wrong = otp === "000000" ? "111111" : "000000";
  await page.getByLabel("Digit 1 of 6").fill(wrong);
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByText("The verification code is incorrect. Please try again.")).toBeVisible();
  await page.getByLabel("Digit 1 of 6").fill(otp);
  await page.getByRole("button", { name: "Verify", exact: true }).click();

  // New password: mismatch is caught, then the server policy is applied.
  await page.locator('input[name="password"]').fill("second-password-2");
  await page.locator('input[name="confirm_password"]').fill("different-password");
  await page.getByRole("button", { name: "Save New Password" }).click();
  await expect(page.getByText("The passwords do not match.").first()).toBeVisible();
  await page.locator('input[name="confirm_password"]').fill("second-password-2");
  await page.getByRole("button", { name: "Save New Password" }).click();
  await expect(page.getByText("Password Reset Successful")).toBeVisible();

  // The old password no longer works; the new one does.
  await page.getByRole("link", { name: "Back to Login" }).click();
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill("first-password-1");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
  await page.locator('input[name="password"]').fill("second-password-2");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("hire a Wakeel, open the workspace and agree a case", async ({ page }) => {
  const errors = watch(page);
  const email = `client-${unique()}@example.test`;
  await page.goto("/login");
  await api(page, "/auth/register", { name: "Journey Client", email, password: PASSWORD, role: "user" });
  const wakeels = (await api(page, "/wakeels")).data as { id: string }[];
  expect(wakeels.length).toBeGreaterThan(0);

  // Client sends a hiring request through the form.
  await page.goto("/hire/" + wakeels[0].id);
  await page.getByRole("button", { name: "Send hiring request" }).click();
  await expect(page.getByText("Please check the highlighted fields.")).toBeVisible();
  await page.locator('select[name="category"]').selectOption("Property dispute");
  await page.locator('textarea[name="requirements"]').fill("Representation in a boundary dispute.");
  await page.locator('textarea[name="description"]').fill("My neighbour built a wall over the boundary line.");
  await page.locator('input[name="budget"]').fill("50000");
  await page.getByRole("button", { name: "Send hiring request" }).click();
  await expect.poll(async () => ((await api(page, "/hiring-requests")).data as unknown[]).length).toBe(1);
  const hiring = ((await api(page, "/hiring-requests")).data as { id: string }[])[0];
  await logout(page);

  // The Wakeel accepts; a workspace is created.
  await login(page, "wakeel@example.test");
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/hiring/" + hiring.id);
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await page.getByRole("button", { name: "Accept and open workspace" }).click();
  await expect(page).toHaveURL(/\/workspaces\/[0-9a-f-]{36}/);
  const workspace = page.url().split("/workspaces/")[1].split(/[#?]/)[0];
  await expect(page.getByRole("heading", { name: "Journey Client" })).toBeVisible();

  // The Wakeel proposes a case; the client reviews and accepts it in the browser.
  const created = await api(page, "/cases", {
    relationship_id: workspace,
    title: "Boundary wall dispute",
    category: "Property dispute",
    description: "Encroachment on the eastern boundary.",
    proposed_fee: "40000.00",
  });
  expect(created.status).toBe(201);
  const caseId = (created.data as { id: string }).id;
  // A proposer can never approve their own proposal.
  expect((await api(page, `/cases/${caseId}/actions`, { action: "accept" })).status).toBe(409);
  await logout(page);

  await login(page, email);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/cases/" + caseId);
  await expect(page.getByRole("heading", { name: "Boundary wall dispute" })).toBeVisible();
  await page.getByRole("button", { name: "Accept", exact: false }).first().click();
  await page.getByRole("button", { name: "Accept case" }).click();
  await expect.poll(async () => ((await api(page, "/cases/" + caseId)).data as { status: string }).status).toBe("ACCEPTED");

  // Case discussion stays out of general chat.
  await page.getByRole("tab", { name: "Discussion" }).click();
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Survey report attached.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Survey report attached.")).toBeVisible();
  const detail = (await api(page, "/cases/" + caseId)).data as { conversation_id: string };
  const general = (await api(page, "/conversations/" + detail.conversation_id)).data as { messages: unknown[] };
  expect(general.messages).toHaveLength(0);

  // Another account cannot open the case or the workspace.
  await logout(page);
  await login(page, "admin@example.test");
  await expect(page).toHaveURL(/\/dashboard/);
  expect((await api(page, "/cases/" + caseId)).status).toBe(404);
  expect((await api(page, "/relationships/" + workspace)).status).toBe(404);
  expect(errors).toEqual([]);
});

const ROUTES: Record<string, string[]> = {
  guest: ["/", "/login", "/register", "/forgot-password", "/wakeels", "/ask", "/agreements/invite", "/no-such-page"],
  user: ["/dashboard", "/wakeels", "/workspaces", "/hiring", "/messages", "/cases", "/cases/new", "/agreements", "/agreements/create", "/agreements/invitations", "/documents", "/calendar", "/notifications", "/profile", "/settings", "/ask"],
  wakeel: ["/dashboard", "/workspaces", "/hiring", "/messages", "/cases", "/agreements", "/documents", "/calendar", "/profile", "/settings"],
  admin: ["/dashboard", "/admin", "/notifications", "/settings"],
};
for (const width of [1440, 768, 390])
  test(`every route renders without errors or horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    const errors = watch(page);
    for (const [role, routes] of Object.entries(ROUTES)) {
      if (role !== "guest") {
        await login(page, `${role}@example.test`);
        await expect(page).toHaveURL(/\/dashboard/);
      }
      for (const route of routes) {
        await page.goto(route, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${role} ${route} overflows by ${overflow}px`).toBeLessThanOrEqual(1);
        await expect(page.getByText("We couldn’t load this"), `${role} ${route}`).toHaveCount(0);
        await expect(page.locator(".lm-root").first(), `${role} ${route}`).toBeVisible();
      }
      if (role !== "guest") await logout(page);
    }
    expect(errors).toEqual([]);
  });

test("network failure shows a clear, retryable message", async ({ page }) => {
  await login(page, "user@example.test");
  await expect(page).toHaveURL(/\/dashboard/);
  await page.route("**/api/platform/cases**", (route) => route.abort());
  await page.goto("/cases");
  await expect(page.getByText("Unable to connect. Check your internet connection and try again.")).toBeVisible();
  await page.unroute("**/api/platform/cases**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Unable to connect.")).toHaveCount(0);
});
