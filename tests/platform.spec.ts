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
  const wizard = await page.getByRole("progressbar", {name:"Agreement progress"}).count();
  for (const [label, value] of Object.entries(fields)) {
    if (wizard && ["Fees", "User responsibilities"].includes(label)) await page.getByRole("button", {name:"Continue",exact:true}).click();
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  if (wizard) await page.getByRole("button", {name:"Continue",exact:true}).click();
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
async function setTheme(page: Page, theme: "light" | "dark") {
  if (page.url() === "about:blank") await page.goto("/");
  const current = await page.locator("html").getAttribute("data-theme");
  if (current !== theme)
    await page
      .getByRole("button", {
        name: "Switch to " + theme + " mode",
        exact: true,
      })
      .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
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
  await expect(page.locator(".lm-chat-sidebar a.selected")).toHaveText(
    "Gambling Law and Penalties",
  );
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
  expect(
    list.find((chat: { id: string }) => saved.endsWith(chat.id)).title,
  ).toBe("Gambling Law and Penalties");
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
  await expect(user.locator(".lm-connection")).toContainText("Live");
  await expect(wakeel.locator(".lm-connection")).toContainText("Live");
  await wakeel
    .getByLabel("Message", { exact: true })
    .fill("Please provide your receipt. I will prepare the terms.");
  await wakeel
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await expect(user.locator(".lm-human-messages")).toContainText(
    "Please provide your receipt.",
  );
  await expect(
    user
      .locator(".lm-human-messages p")
      .filter({ hasText: "Please provide your receipt." }),
  ).toHaveCount(1);
  await userContext.setOffline(true);
  await expect(user.locator(".lm-connection")).toContainText("Offline");
  await wakeel
    .getByLabel("Message", { exact: true })
    .fill("This message was sent while you were offline.");
  await wakeel
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await userContext.setOffline(false);
  await expect(user.locator(".lm-connection")).toContainText("Live");
  await expect(user.locator(".lm-human-messages")).toContainText(
    "while you were offline",
  );
  await user.getByRole("button", { name: "Mark read", exact: true }).click();
  await expect(user.locator(".lm-thread-list")).not.toContainText("unread");
  await user.waitForLoadState("networkidle");
  let repeatedReads = 0;
  const countReads = (request: import("@playwright/test").Request) => {
    if (
      request.method() === "GET" &&
      /api\/platform\/(conversations|notifications)/.test(request.url())
    )
      repeatedReads++;
  };
  user.on("request", countReads);
  await user.waitForTimeout(11000);
  user.off("request", countReads);
  expect(
    repeatedReads,
    "An idle live conversation must not poll HTTP endpoints",
  ).toBe(0);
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
  await wakeel.getByRole("button", { name: "Create agreement draft" }).click();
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
  await user.getByLabel("Update or reason for change").fill("Receipt ready for review.");
  await user.getByRole("button", { name: "Save case update", exact: true }).click();
  await expect(user.getByRole("status")).toContainText("Case update saved");
  for (const [width, theme] of [
    [1440, "light"],
    [768, "light"],
    [390, "light"],
    [1440, "dark"],
    [768, "dark"],
    [390, "dark"],
  ] as const) {
    await setTheme(user, theme);
    await setTheme(wakeel, theme);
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
      path: "test-results/platform/cases-" + theme + "-" + width + ".png",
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
  for (const [width, theme] of [
    [1440, "light"],
    [768, "light"],
    [390, "light"],
    [1440, "dark"],
    [768, "dark"],
    [390, "dark"],
  ] as const) {
    await setTheme(page, theme);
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
      if (path === "/wakeels") {
        await expect(
          page
            .getByRole("link", { name: "View profile", exact: false })
            .first(),
        ).toBeVisible();
      }
      if (path === "/register") {
        await page.getByLabel("Account type").selectOption("wakeel");
        await expect(page.getByLabel("Bar registration number")).toBeVisible();
      }
      await fits(page);
    }
    await page.goto("/");
    await page.screenshot({
      path: "test-results/platform/home-" + theme + "-" + width + ".png",
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Registered Person");
  await page.getByLabel("City", { exact: true }).fill("Lahore");
  await page.getByLabel("Email address").fill("registered@example.test");
  await page.getByLabel("Password", { exact: true }).fill("abc123");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await login(page, "admin");
  for (const [width, theme] of [
    [1440, "light"],
    [768, "light"],
    [390, "light"],
    [1440, "dark"],
    [768, "dark"],
    [390, "dark"],
  ] as const) {
    await setTheme(page, theme);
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

test("theme persistence, private cache reuse and bounded long chat layout", async ({
  page,
}) => {
  await page.goto("/");
  await setTheme(page, "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  for (const path of ["/inspect", "/admin/ingest", "/admin/ingest/inspect"]) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(
      page.getByRole("button", { name: "Switch to light mode", exact: true }),
    ).toBeVisible();
    await fits(page);
  }
  await login(page);
  await page.goto("/ask");
  await expect(page.locator(".lm-chat-sidebar")).toContainText(
    "Long History Fixture",
  );
  await page.waitForLoadState("networkidle");
  let lists = 0;
  const onRequest = (request: import("@playwright/test").Request) => {
    if (
      request.method() === "GET" &&
      request.url().endsWith("/api/platform/chats")
    )
      lists++;
  };
  page.on("request", onRequest);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByRole("link", { name: "Ask AI", exact: true }).first().click();
  await page.waitForLoadState("networkidle");
  expect(lists).toBe(0);
  page.off("request", onRequest);
  const chat = { id: "11111111-1111-4111-8111-111111111111" };
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/ask/" + chat.id);
    await expect(page.locator(".lm-assistant-bubble")).toHaveCount(50);
    await fits(page);
    const composer = page.locator(".lm-composer");
    await expect(composer).toBeVisible();
    expect(
      (await composer.boundingBox())!.y +
        (await composer.boundingBox())!.height,
    ).toBeLessThanOrEqual(845);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight),
    ).toBeLessThanOrEqual(845);
    await expect
      .poll(() =>
        page
          .locator(".lm-chat-messages")
          .evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight),
      )
      .toBeLessThan(3);
    await page.locator(".lm-chat-messages").evaluate((e) => {
      e.scrollTop = 0;
    });
    await page
      .getByRole("button", { name: "Load earlier messages", exact: true })
      .click();
    await expect(page.locator(".lm-assistant-bubble")).toHaveCount(55);
    await page
      .getByRole("button", { name: "Latest message", exact: false })
      .click();
    await expect
      .poll(() =>
        page
          .locator(".lm-chat-messages")
          .evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight),
      )
      .toBeLessThan(3);
    await page.screenshot({
      path: "test-results/platform/chat-dark-" + width + ".png",
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ask");
  const question = page.getByLabel("Your question", { exact: true });
  await question.fill(
    "What does Section 3 of the Punjab Prevention of Gambling Ordinance 1978 say?",
  );
  await page.getByRole("button", { name: "Send", exact: false }).click();
  await expect(question).toHaveValue("");
  await expect(page.locator(".lm-user-bubble")).toHaveCount(1);
  await expect(page.locator(".lm-assistant-bubble")).toHaveCount(1);
  await expect(page.locator(".lm-chat-sidebar a.selected")).toHaveText(
    "Gambling Law and Penalties",
  );
});

test("retained administration tools fit every viewport in both themes", async ({
  page,
}) => {
  await page.goto("/");
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [
        "/inspect",
        "/admin/ingest",
        "/admin/ingest/inspect",
      ]) {
        await page.goto(path);
        await expect(
          page.getByRole("button", {
            name:
              "Switch to " + (theme === "dark" ? "light" : "dark") + " mode",
            exact: true,
          }),
        ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await fits(page);
        if (path === "/admin/ingest") {
          const contrast = await page
            .locator(".lm-legacy-primary")
            .evaluate((button) => {
              const luminance = (color: string) => {
                const values = color
                  .match(/[0-9.]+/g)!
                  .slice(0, 3)
                  .map(Number)
                  .map((n) => {
                    const c = n / 255;
                    return c <= 0.04045
                      ? c / 12.92
                      : Math.pow((c + 0.055) / 1.055, 2.4);
                  });
                return (
                  values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722
                );
              };
              const style = getComputedStyle(button);
              const a = luminance(style.color),
                b = luminance(style.backgroundColor);
              return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            });
          expect(contrast).toBeGreaterThanOrEqual(4.5);
        }
        await page.screenshot({
          path:
            "test-results/platform/tools-" +
            path.replaceAll("/", "-") +
            "-" +
            theme +
            "-" +
            width +
            ".png",
          fullPage: true,
        });
      }
    }
  }
});
