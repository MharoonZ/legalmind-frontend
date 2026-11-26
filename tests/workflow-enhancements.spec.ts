import { test, expect, type Page, type BrowserContext } from "@playwright/test";

async function login(page: Page, role: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(role + "@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
}
async function api(context: BrowserContext, path: string, data?: unknown) {
  const response = await context.request.fetch("/api/platform" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: { "X-LegalMind-Client": "web" },
    data,
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

test("guided draft resumes and independent case links without sharing private draft", async ({
  page,
  context,
  browser,
}) => {
  await login(page, "user");
  const wakeel = (await api(context, "/wakeels"))[0];
  const thread = await api(context, "/conversations", {
    wakeel_id: wakeel.user_id,
  });
  await api(context, "/conversations/" + thread.id + "/messages", {
    body: "Please prepare an agreement for this case",
    request_id: crypto.randomUUID(),
  });
  await page.goto("/cases/new");
  await page
    .getByLabel("Case title", { exact: true })
    .fill("Independent browser case");
  await page
    .getByLabel("Case details", { exact: true })
    .fill("Manage a matter independently of any agreement.");
  await page
    .getByLabel("Assign a Wakeel (optional)")
    .selectOption(wakeel.user_id);
  await page.getByRole("button", { name: "Create case", exact: true }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+$/);
  const caseId = page.url().split("/").at(-1);
  const wc = await browser.newContext(),
    wp = await wc.newPage();
  await login(wp, "wakeel");
  await wp.goto("/agreements/new/" + thread.id + "?case=" + caseId);
  await wp
    .getByLabel("Contract title", { exact: true })
    .fill("Resumable browser agreement");
  await expect(wp.getByRole("status")).toHaveText("Draft saved");
  await wp.reload();
  await expect(wp.getByLabel("Contract title", { exact: true })).toHaveValue(
    "Resumable browser agreement",
  );
  for (const name of [
    "Description and purpose",
    "Scope of work",
    "Deliverables",
  ])
    await wp
      .getByLabel(name, { exact: true })
      .fill("Complete the agreed legal work");
  await wp.getByRole("button", { name: "Continue", exact: true }).click();
  await wp.getByLabel("Fees", { exact: true }).fill("5000");
  await wp.getByLabel("Payment terms", { exact: true }).fill("On completion");
  await wp.getByLabel("Start date", { exact: true }).fill("2027-01-01");
  await wp.getByLabel("Completion date", { exact: true }).fill("2027-02-01");
  await wp.getByRole("button", { name: "Continue", exact: true }).click();
  for (const name of [
    "User responsibilities",
    "Wakeel responsibilities",
    "Conditions and obligations",
  ])
    await wp
      .getByLabel(name, { exact: true })
      .fill("Follow the agreed responsibilities");
  await wp.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    wp.getByRole("heading", { name: "Review", exact: true }),
  ).toBeVisible();
  await wp
    .getByRole("button", { name: "Create agreement draft", exact: true })
    .click();
  await expect(wp).toHaveURL(/\/agreements\/[0-9a-f-]+$/);
  await page.getByRole("tab", { name: "Agreements", exact: true }).click();
  await expect(page.getByText("No agreements linked yet.")).toBeVisible();
  await wp.getByRole("button", { name: "send", exact: true }).click();
  await wp.getByRole("button", { name: "Confirm send", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /Resumable browser agreement/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Switch to dark mode", exact: true })
    .click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBeTruthy();
  await wc.close();
});

test("OTP recovery screens preserve input and confirm passwords", async ({
  page,
}) => {
  await page.route("**/api/platform/auth/forgot-password", (route) =>
    route.fulfill({
      json: {
        challenge_id: "11111111-1111-4111-8111-111111111111",
        message:
          "If this email has an active account, a code will arrive shortly.",
      },
    }),
  );
  await page.route("**/api/platform/auth/verify-otp", (route) =>
    route.fulfill({ json: { token: "test-reset-token-for-ui-only" } }),
  );
  await page.route("**/api/platform/auth/reset", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  await page.goto("/forgot-password");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("test@example.test");
  await page
    .getByRole("button", { name: "Send reset code", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /Resend in/ })).toBeDisabled();
  await page.getByLabel("Six-digit code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Verify code", exact: true }).click();
  await page.getByLabel("New password", { exact: true }).fill("new-password");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("different-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.locator(".lm-error[role=alert]")).toHaveText(
    "The passwords do not match.",
  );
  await expect(page.getByLabel("New password", { exact: true })).toHaveValue(
    "new-password",
  );
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("new-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Password updated", exact: true }),
  ).toBeVisible();
});
