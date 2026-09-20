import { test, expect } from "@playwright/test";
import fixtures from "./fixtures/ask.json";

// Copied verbatim from backend abdullah commit ed39e34. These are mock data,
// not assertions about legal accuracy. Only the @live test calls real /ask.
const endpoint = "http://127.0.0.1:8000/ask";

test.beforeEach(async ({ page }) => { await page.goto("/"); });

test("validates trimmed questions without sending a request", async ({ page }) => {
  let requests = 0;
  await page.route(endpoint, async (route) => { requests++; await route.abort(); });
  for (const question of ["", "  ab  ", "x".repeat(501)]) {
    await page.getByRole("textbox", { name: "Your question" }).fill(question);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a question between 3 and 500 characters.");
  }
  expect(requests).toBe(0);
});

test("sends the exact request, shows loading, and reveals returned evidence", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  await page.route(endpoint, async (route) => {
    requests++;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ question: "What makes an agreement a contract?" });
    await gate;
    await route.fulfill({ json: fixtures.supported });
  });
  await page.getByRole("textbox", { name: "Your question" }).fill("  What makes an agreement a contract?  ");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("button", { name: "Asking…" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "Your question" })).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Waiting for LegalMind");
  release();
  await expect(page.getByText(fixtures.supported.answer, { exact: true })).toBeVisible();
  await expect(page.getByText(fixtures.supported.quote, { exact: true })).not.toBeVisible();
  const citation = page.locator("summary");
  await expect(citation).toHaveText("Section 10 · Page 7 — View evidence");
  await citation.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(fixtures.supported.quote, { exact: true })).toBeVisible();
  await expect(page.getByText(fixtures.supported.evidence_id, { exact: true })).toBeVisible();
  expect(requests).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("unsupported response removes previous evidence", async ({ page }) => {
  let supported = true;
  await page.route(endpoint, (route) => route.fulfill({ json: supported ? fixtures.supported : fixtures.unsupported }));
  await page.getByRole("textbox", { name: "Your question" }).fill("What makes an agreement a contract?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.locator("summary").click();
  await expect(page.getByText(fixtures.supported.quote, { exact: true })).toBeVisible();
  supported = false;
  await page.getByRole("textbox", { name: "Your question" }).fill("A question without supporting evidence");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Answer not supported", { exact: true })).toBeVisible();
  await expect(page.getByText(fixtures.unsupported.answer, { exact: true })).toBeVisible();
  await expect(page.locator("details")).toHaveCount(0);
  await expect(page.getByText(fixtures.supported.quote, { exact: true })).toHaveCount(0);
});

for (const scenario of [
  { name: "server error", status: 500, body: {}, message: "HTTP 500" },
  { name: "validation error", status: 422, body: {}, message: "Your question was not accepted" },
  { name: "rate limit", status: 429, body: {}, message: "Too many requests" },
  { name: "missing evidence", status: 200, body: { ...fixtures.supported, quote: null }, message: "incomplete or unexpected" },
  { name: "unsupported with evidence", status: 200, body: { ...fixtures.unsupported, section: 10 }, message: "incomplete or unexpected" },
]) {
  test(`handles ${scenario.name} and allows retry`, async ({ page }) => {
    let failed = true;
    await page.route(endpoint, (route) => route.fulfill({ status: failed ? scenario.status : 200, json: failed ? scenario.body : fixtures.supported }));
    await page.getByRole("textbox", { name: "Your question" }).fill("What makes an agreement a contract?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(scenario.message);
    await expect(page.locator("details")).toHaveCount(0);
    failed = false;
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByText(fixtures.supported.answer, { exact: true })).toBeVisible();
  });
}

test("handles network failure", async ({ page }) => {
  await page.route(endpoint, (route) => route.abort("failed"));
  await page.getByRole("textbox", { name: "Your question" }).fill("What is a contract?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Cannot reach LegalMind");
});

test("handles non-JSON responses", async ({ page }) => {
  await page.route(endpoint, (route) => route.fulfill({ contentType: "text/html", body: "<html>Unavailable</html>" }));
  await page.getByRole("textbox", { name: "Your question" }).fill("What is a contract?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("unreadable response");
});

test("times out and restores the form", async ({ page }) => {
  await page.clock.install();
  await page.route(endpoint, () => {});
  await page.getByRole("textbox", { name: "Your question" }).fill("What is a contract?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.clock.fastForward(30_001);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("request took too long");
  await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeEnabled();
});

test("@live displays the running backend's actual sample response", async ({ page, request }) => {
  test.skip(process.env.LEGALMIND_LIVE_API !== "1", "Set LEGALMIND_LIVE_API=1 with the backend running.");
  const response = await request.post(endpoint, { data: { question: "What makes an agreement a contract?" } });
  expect(response.ok()).toBe(true);
  const actual = await response.json();
  expect(actual.supported).toBe(true);
  await page.getByRole("textbox", { name: "Your question" }).fill("What makes an agreement a contract?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(actual.answer, { exact: true })).toBeVisible();
  await expect(page.locator("summary")).toContainText(`Section ${actual.section} · Page ${actual.page}`);
  await page.locator("summary").click();
  await expect(page.getByText(actual.quote, { exact: true })).toBeVisible();
  await expect(page.getByText(actual.evidence_id, { exact: true })).toBeVisible();
});
