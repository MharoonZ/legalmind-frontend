import { test, expect, type Page } from "@playwright/test";
import { answered, insufficient, instrument } from "./fixtures";

const api = "http://127.0.0.1:8000";
async function mockResponse(page: Page, body: unknown, status = 200) {
  await page.route(`${api}/ask`, (route) => route.fulfill({ status, json: body, headers: { "Access-Control-Allow-Origin": "http://localhost:3000" } }));
}
async function ask(page: Page, question = "What does Section 5 of the Test Act say?") {
  await page.getByLabel("Your question", { exact: true }).fill(question);
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
}
test.beforeEach(async ({ page }) => {
  await page.route(`${api}/openapi.json`, (route) => route.fulfill({ json: { paths: { "/ask": { post: {} } } } }));
  await page.goto("/inspect");
});

test("examples fill the question without sending an AI request; invalid input stays local", async ({ page }) => {
  let sent = 0;
  await page.route(`${api}/ask`, async (route) => { sent++; await route.fulfill({ json: answered }); });
  await page.getByRole("button", { name: "Read a section" }).click();
  await expect(page.getByLabel("Your question", { exact: true })).toHaveValue(/Section 19/);
  expect(sent).toBe(0);
  await ask(page, "??");
  await expect(page.getByRole("alert", { name: "Question request error" })).toContainText("including a letter or number");
  expect(sent).toBe(0);
});

test("keyboard users can skip straight to the question", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to question" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Your question", { exact: true })).toBeFocused();
});

test("posts the actual question schema, disables duplicate submissions, and opens citation evidence", async ({ page }) => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const requests: unknown[] = [];
  await page.route(`${api}/ask`, async (route) => { requests.push(route.request().postDataJSON()); await pending; await route.fulfill({ json: answered }); });
  await ask(page);
  await expect(page.getByRole("button", { name: "Checking evidence" })).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Retrieving and checking");
  finish();
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
  expect(requests).toEqual([{ question: "What does Section 5 of the Test Act say?" }]);
  await page.getByRole("button", { name: /Synthetic Test Act/ }).click();
  await expect(page.getByRole("blockquote")).toContainText("synthetic source quotation");
  await expect(page.getByText(answered.citations[0].evidence_id, { exact: true })).toBeVisible();
  await expect(page.getByText("synthetic.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open supplied source/ })).toHaveCount(0);
  await page.screenshot({ path: "test-results/ui/desktop-review.png", fullPage: true });
});

test("shows insufficient evidence honestly without citations", async ({ page }) => {
  await mockResponse(page, insufficient); await ask(page);
  await expect(page.getByRole("heading", { name: "Not enough evidence" })).toBeVisible();
  await expect(page.getByText("No citations returned", { exact: true })).toBeVisible();
  await expect(page.getByText("No relevant source was found.", { exact: true })).toBeVisible();
});

test("shows partial coverage and its specific missing information", async ({ page }) => {
  await mockResponse(page, { ...answered, status: "partial", missing_support: "The exception is not included in this evidence." }); await ask(page);
  await expect(page.getByRole("heading", { name: "Only part of the answer" })).toBeVisible();
  await expect(page.getByText("The exception is not included in this evidence.", { exact: true })).toBeVisible();
});

test("passes a factual follow-up with the original question in context", async ({ page }) => {
  const original = "May I act under this section?";
  const requests: { question: string; context?: { previous_query: string } }[] = [];
  await page.route(`${api}/ask`, async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: requests.length === 1 ? { ...answered, status: "clarification_needed", question: original, clarification_question: "Do you have a signed permit?", missing_support: "Whether a signed permit exists." } : answered });
  });
  await ask(page, original);
  await page.getByRole("button", { name: "Add the missing detail" }).click();
  await page.getByLabel("Your follow-up detail").fill("Yes, I have a signed permit.");
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
  expect(requests[1]).toEqual({ question: "Yes, I have a signed permit.", context: { previous_query: original } });
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
  expect(requests[2]).toEqual(requests[1]);
  await page.getByRole("button", { name: "New question", exact: true }).click();
  await ask(page, "A separate question about another law.");
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
  expect(requests[3]).toEqual({ question: "A separate question about another law." });
});

test("selects an actual returned law without inventing an instrument ID", async ({ page }) => {
  const requests: unknown[] = [];
  await page.route(`${api}/ask`, async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: requests.length === 1 ? { ...insufficient, status: "clarification_needed", clarification_question: "Which law do you mean?", clarification_options: [{ instrument_id: instrument, instrument_title: "Synthetic Test Act" }] } : answered });
  });
  await ask(page, "Section 5");
  await page.getByRole("button", { name: "Synthetic Test Act" }).click();
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
  expect(requests[1]).toEqual({ question: "Section 5", law: "Synthetic Test Act", context: { instrument_id: instrument } });
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
  expect(requests[2]).toEqual(requests[1]);
});

test("service unavailability is separate from insufficient evidence", async ({ page }) => {
  await mockResponse(page, { ...insufficient, status: "service_unavailable", answer: "The answer service is temporarily unavailable." }, 503); await ask(page);
  await expect(page.getByRole("heading", { name: "Backend unavailable" })).toBeVisible();
  await expect(page.getByText("This is a service problem.", { exact: false })).toBeVisible();
});

test("explains connection failures and accepts a manual retry", async ({ page }) => {
  await page.route(`${api}/ask`, (route) => route.abort("connectionrefused")); await ask(page);
  await expect(page.getByRole("alert", { name: "Question request error" })).toContainText("Cannot reach the backend");
  await mockResponse(page, answered);
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("heading", { name: "Answer returned" })).toBeVisible();
});

test("rejects invalid JSON contracts instead of showing a made-up answer", async ({ page }) => {
  await mockResponse(page, { answer: "Unverified answer" }); await ask(page);
  await expect(page.getByRole("alert", { name: "Question request error" })).toContainText("does not match");
  await expect(page.getByText("Unverified answer")).toHaveCount(0);
});

test("rejects broken citation indexes and unsafe source links", async ({ page }) => {
  await mockResponse(page, { ...answered, claims: [{ ...answered.claims[0], citation_indexes: [99] }] }); await ask(page);
  await expect(page.getByRole("alert", { name: "Question request error" })).toContainText("does not match");
  await mockResponse(page, { ...answered, citations: [{ ...answered.citations[0], source_url: "javascript:alert(1)" }] });
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await page.getByRole("button", { name: /Synthetic Test Act/ }).click();
  await expect(page.getByRole("link", { name: /Open supplied source/ })).toHaveCount(0);
});

test("cancels without letting a late response replace a newer one", async ({ page }) => {
  await page.route(`${api}/ask`, async (route) => { await new Promise((resolve) => setTimeout(resolve, 700)); await route.fulfill({ json: answered }).catch(() => {}); });
  await ask(page);
  await page.getByRole("button", { name: "Cancel request" }).click();
  await expect(page.getByRole("button", { name: "Ask LegalMind" })).toBeEnabled();
  await expect(page.getByRole("status")).toContainText("cancelled");
  await page.waitForTimeout(800);
  await expect(page.getByRole("heading", { name: "Answer returned" })).toHaveCount(0);
});

test("bounds combined follow-up input and keeps source HTML as text", async ({ page }) => {
  await mockResponse(page, { ...answered, status: "clarification_needed", clarification_question: "Which detail applies?", answer: "<script>alert('unsafe')</script>" });
  await ask(page, "A".repeat(3950));
  await expect(page.getByText("<script>alert('unsafe')</script>", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add the missing detail" }).click();
  await page.getByLabel("Your follow-up detail").fill("B".repeat(80));
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("alert", { name: "Question request error" })).toContainText("within 4,000 characters");
});

test("remains usable on a narrow phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockResponse(page, answered); await ask(page);
  await page.getByRole("button", { name: /Synthetic Test Act/ }).click();
  await expect(page.getByRole("blockquote")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/ui/mobile-review.png", fullPage: true });
});
