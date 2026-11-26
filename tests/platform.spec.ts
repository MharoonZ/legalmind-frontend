import { test, expect, type Page, type BrowserContext } from "@playwright/test";

async function login(page: Page, role = "user") {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(role + "@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
}
async function call(context: BrowserContext, path: string, data?: unknown) {
  const r = await context.request.fetch("/api/platform" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: { "X-LegalMind-Client": "web" },
    data,
  });
  expect(r.ok(), await r.text()).toBeTruthy();
  return r.json();
}
async function fillTerms(page: Page) {
  const fields: Record<string, string> = {
    "Contract title": "Consumer complaint preparation",
    "Description and purpose": "Prepare documents for a consumer complaint",
    "Scope of work": "Review evidence and prepare the complaint",
    Deliverables: "Written complaint and evidence list",
    Fees: "5000",
    "Payment terms": "On completion",
    "Start date": "2026-12-01",
    "Completion date": "2026-12-20",
    "User responsibilities": "Provide receipts and evidence",
    "Wakeel responsibilities": "Prepare the complaint documents",
    "Conditions and obligations": "Work within the agreed scope",
    "Required documents": "Receipt and photographs",
    "Other terms": "Written updates",
  };
  for (const [label, value] of Object.entries(fields))
    await page.getByLabel(label, { exact: true }).fill(value);
}
async function action(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm " + name, exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("recorded");
}
async function sign(page: Page, name: string) {
  await page.getByRole("button", { name: "sign", exact: true }).click();
  await page.getByLabel("Type your full name: " + name).fill(name);
  await page.getByLabel("I have read and agree").check();
  await page.getByRole("button", { name: "Confirm sign", exact: true }).click();
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBeTruthy();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
}

test("guest chat, login transition, saved history and logout", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ask AI", exact: true }).first().click();
  await expect(page).toHaveURL(/\/ask$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/ask$/);
  await page
    .getByLabel("Your question", { exact: true })
    .fill(
      "What is Section 3 of the Punjab Prevention of Gambling Ordinance 1978?",
    );
  await page.getByRole("button", { name: "Send", exact: false }).click();
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(1);
  await expect(page.locator(".lm-sources details").first()).toBeVisible();
  await page.reload();
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(1);
  await page.getByRole("link", { name: "Log in", exact: true }).last().click();
  await page.getByLabel("Email address").fill("user@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/ask$/);
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Save and continue", exact: true })
    .click();
  await expect(page).toHaveURL(/\/ask\/[a-f0-9-]+$/);
  const saved = page.url();
  await page
    .getByLabel("Your question", { exact: true })
    .fill("What is its punishment?");
  await page.getByRole("button", { name: "Send", exact: false }).click();
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(2);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(0);
  await login(page);
  await page.goto(saved);
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(2);
  const list = await call(context, "/chats");
  expect(list.length).toBeGreaterThan(0);
});

test("messaging, preparation, revision, mutual signing and completion", async ({
  browser,
}) => {
  const userContext = await browser.newContext(),
    wakeelContext = await browser.newContext();
  const user = await userContext.newPage(),
    wakeel = await wakeelContext.newPage();
  await login(user);
  await login(wakeel, "wakeel");
  await user.goto("/wakeels");
  await user.getByRole("link", { name: "View profile" }).first().click();
  const wakeelProfileUrl = user.url();
  await user.getByRole("button", { name: "Start a conversation" }).click();
  await expect(user).toHaveURL(/\/messages\/[a-f0-9-]+$/);
  const threadUrl = user.url();
  await user
    .getByLabel("Message", { exact: true })
    .fill("Please prepare a consumer complaint for me.");
  await user.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(user.locator(".lm-human-messages")).toContainText(
    "Please prepare",
  );
  await wakeel.goto(threadUrl);
  await expect(wakeel.locator(".lm-human-messages")).toContainText(
    "Please prepare",
  );
  await wakeel
    .getByLabel("Message", { exact: true })
    .fill("Please provide your receipt. I will prepare the terms.");
  await wakeel
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await user
    .getByRole("link", { name: "Request contract preparation", exact: true })
    .click();
  await user.getByLabel("Request title").fill("Prepare consumer claim");
  await user
    .getByLabel("Requirements and background")
    .fill("Prepare the complaint and supporting evidence list.");
  await user.getByRole("button", { name: "Send preparation request" }).click();
  await expect(user).toHaveURL(/\/agreements$/);
  await wakeel.goto("/agreements");
  await wakeel
    .getByRole("link", { name: "Prepare agreement", exact: true })
    .first()
    .click();
  await fillTerms(wakeel);
  await wakeel.getByRole("button", { name: "Create draft" }).click();
  await expect(wakeel).toHaveURL(/\/agreements\/[a-f0-9-]+$/);
  const agreementUrl = wakeel.url();
  await action(wakeel, "send");
  await user.goto(agreementUrl);
  await user
    .getByRole("button", { name: "request changes", exact: true })
    .click();
  await user
    .getByLabel("Reason or explanation")
    .fill("Please reduce the fees to 4000.");
  await user.getByRole("button", { name: "Confirm request changes" }).click();
  await wakeel.reload();
  await wakeel.getByRole("button", { name: "revise", exact: true }).click();
  await wakeel
    .getByLabel("Reason or explanation")
    .fill("Reduced the fee as requested.");
  await wakeel.getByLabel("Fees", { exact: true }).fill("4000");
  await wakeel.getByRole("button", { name: "Confirm revise" }).click();
  await user.reload();
  await expect(user.getByLabel("Version history")).toHaveValue("2");
  await action(user, "accept");
  await sign(user, "User Tester");
  await wakeel.reload();
  await sign(wakeel, "Wakeel Tester");
  await expect(wakeel.locator(".lm-page-heading .lm-badge")).toHaveText(
    "active",
  );
  await user.reload();
  await action(user, "request closure");
  await wakeel.reload();
  await action(wakeel, "confirm closure");
  await expect(wakeel.locator(".lm-page-heading .lm-badge")).toHaveText(
    "completed",
  );
  await user.reload();
  await user
    .getByLabel("Your review", { exact: true })
    .fill("Clear communication and helpful preparation.");
  await user.getByRole("button", { name: "Submit review" }).click();
  await expect(user.getByRole("status")).toContainText("review was saved");
  await user.getByRole("link", { name: "Open a related case" }).click();
  await user.getByLabel("Case title").fill("Consumer claim");
  await user
    .getByLabel("Case details")
    .fill("Complaint documents and important dates.");
  await user.getByRole("button", { name: "Create case", exact: true }).click();
  await expect(user).toHaveURL(/\/cases\/[a-f0-9-]+$/);
  const caseUrl = user.url();
  await user.getByLabel("Note or update").fill("Receipt ready for review.");
  await user.getByRole("button", { name: "Add update", exact: true }).click();
  await expect(user.getByRole("status")).toContainText("Update saved");
  for (const width of [1440, 768, 390]) {
    await user.setViewportSize({ width, height: 900 });
    for (const path of [
      "/dashboard",
      "/ask",
      "/wakeels",
      wakeelProfileUrl,
      "/profile",
      "/settings",
      "/notifications",
      "/messages",
      threadUrl,
      "/agreements",
      agreementUrl,
      threadUrl.replace("/messages/", "/agreements/request/"),
      "/cases",
      caseUrl,
      agreementUrl.replace("/agreements/", "/cases/new/"),
    ]) {
      await user.goto(path);
      await user.waitForLoadState("networkidle");
      await fits(user);
    }
    await user.screenshot({
      path: "test-results/platform/cases-" + width + ".png",
      fullPage: true,
    });
    await wakeel.setViewportSize({ width, height: 900 });
    for (const path of [
      "/dashboard",
      "/profile",
      threadUrl.replace("/messages/", "/agreements/new/"),
    ]) {
      await wakeel.goto(path);
      await wakeel.waitForLoadState("networkidle");
      await fits(wakeel);
    }
  }
  await userContext.close();
  await wakeelContext.close();
});

test("public navigation, registration and admin responsive pages", async ({
  page,
}) => {
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/login",
      "/register",
      "/forgot-password",
      "/reset-password",
      "/wakeels",
      "/ask",
    ]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      if (path === "/register") {
        await page.getByLabel("Account type").selectOption("wakeel");
        await expect(page.getByLabel("Bar registration number")).toBeVisible();
      }
      await fits(page);
    }
    await page.goto("/");
    await page.screenshot({
      path: "test-results/platform/home-" + width + ".png",
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Registered Person");
  await page.getByLabel("City", { exact: true }).fill("Lahore");
  await page.getByLabel("Email address").fill("registered@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("registration-test-password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await login(page, "admin");
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin");
    await page.waitForLoadState("networkidle");
    await fits(page);
  }
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=/);
});
