import { test, expect } from "@playwright/test";

// No route mocks: these exercise the actual running backend and browser CORS.
test("real backend returns an honest unsupported state", async ({ page }) => {
  await page.goto("/inspect");
  await page.getByLabel("Your question", { exact: true }).fill("What does Section 9999 of the Consumer Protection Act say?");
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("heading", { name: "Not enough evidence" })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("No citations returned", { exact: true })).toBeVisible();
});

test("real AI answer can be submitted and its returned citation inspected", async ({ page }) => {
  test.skip(process.env.LEGALMIND_LIVE_AI !== "1", "Explicit opt-in: sends one real question to the configured LLM.");
  await page.goto("/inspect");
  await page.getByRole("button", { name: "Read a section" }).click();
  await page.getByRole("button", { name: "Ask LegalMind" }).click();
  await expect(page.getByRole("heading", { name: "Answer returned", exact: true })).toBeVisible({ timeout: 240_000 });
  const citations = page.getByRole("button", { name: /The Punjab Consumer Protection Act/ });
  await expect(citations.first()).toBeVisible();
  await citations.first().click();
  await expect(page.getByRole("blockquote")).toBeVisible();
  await expect(page.getByText("Evidence ID", { exact: true })).toBeVisible();
  // Deliberately do not record real legal text in screenshots or traces.
});
