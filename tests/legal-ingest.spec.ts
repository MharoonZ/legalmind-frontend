import { expect, test } from "@playwright/test";

const endpoint = "http://127.0.0.1:8000/local-admin/legal/uploads";

const uploaded = {
  jurisdiction_id: "11111111-1111-4111-8111-111111111111",
  instrument_id: "22222222-2222-4222-8222-222222222222",
  legal_version_id: "33333333-3333-4333-8333-333333333333",
  file_id: "44444444-4444-4444-8444-444444444444",
  job_id: "55555555-5555-4555-8555-555555555555",
  canonical_title: "The Punjab Murderous Outrages Act, 1867",
  edition_key: "punjab-laws-snapshot-2026-10-05",
  original_filename: "punjab-act.pdf",
  sha256: "a".repeat(64),
  page_count: 6,
  job_status: "queued",
  already_registered: false,
  created_at: "2026-10-05T12:00:00Z",
};

test.beforeEach(async ({ page }) => {
  await page.route(endpoint, (route) => route.fulfill({ json: [] }));
  await page.goto("/admin/ingest");
});

test("shows a local-only registration screen and validates file selection", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Upload a legal PDF" })).toBeVisible();
  await expect(page.getByLabel("Document type").getByRole("option", { name: "Ordinance" })).toHaveCount(1);
  await expect(page.getByText("Local only · No login")).toBeVisible();
  await page.getByLabel("Official title").fill(uploaded.canonical_title);
  await page.getByLabel("Citation key").fill("punjab-murderous-outrages-act-1867");
  await page.getByLabel("Edition key").fill(uploaded.edition_key);
  await page.getByRole("button", { name: "Upload and register PDF" }).click();
  await expect(page.locator('form [role="alert"]')).toHaveText("Choose a PDF file before uploading.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("submits a PDF and shows the queued extraction job", async ({ page }) => {
  let posted = false;
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    posted = true;
    expect(route.request().postData()).toContain("punjab-murderous-outrages-act-1867");
    expect(route.request().postData()).toContain("punjab-act.pdf");
    await route.fulfill({ status: 201, json: uploaded });
  });
  await page.getByLabel("Official title").fill(uploaded.canonical_title);
  await page.getByLabel("Citation key").fill("punjab-murderous-outrages-act-1867");
  await page.getByLabel("Edition key").fill(uploaded.edition_key);
  await page.getByLabel("Official source URL").fill("https://www.punjablaws.gov.pk/lawspdf//2.pdf");
  await page.getByLabel("PDF file").setInputFiles({ name: "punjab-act.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-test") });
  await page.getByRole("button", { name: "Upload and register PDF" }).click();
  await expect(page.getByText("PDF registered successfully")).toBeVisible();
  await expect(page.getByText(uploaded.job_id)).toBeVisible();
  await expect(page.getByText("queued", { exact: true })).toBeVisible();
  expect(posted).toBe(true);
});

test("explains when the local backend is disabled", async ({ page }) => {
  await page.route(endpoint, (route) => route.fulfill({ status: 404, json: { detail: "Not found" } }));
  await page.getByLabel("Official title").fill(uploaded.canonical_title);
  await page.getByLabel("Citation key").fill("punjab-murderous-outrages-act-1867");
  await page.getByLabel("Edition key").fill(uploaded.edition_key);
  await page.getByLabel("PDF file").setInputFiles({ name: "punjab-act.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-test") });
  await page.getByRole("button", { name: "Upload and register PDF" }).click();
  await expect(page.locator('form [role="alert"]')).toContainText("LEGAL_INGEST_ENABLED");
});

test("loads older documents for review without hiding the upload form", async ({ page }) => {
  await page.route(`${endpoint}?offset=25`, (route) => route.fulfill({ json: [
    { ...uploaded, file_id: "older-file", legal_version_id: "older-version", canonical_title: "Older pilot PDF" },
  ] }));
  await page.route(endpoint, (route) => route.fulfill({ json: Array.from({ length: 25 }, (_, index) => ({
    ...uploaded, file_id: `file-${index}`, legal_version_id: `version-${index}`, canonical_title: `Pilot PDF ${index + 1}`,
  })) }));
  await page.goto("/admin/ingest");
  await page.getByRole("button", { name: "Load more documents" }).click();
  await expect(page.getByRole("region", { name: "Review saved documents" })).toContainText("Older pilot PDF");
  await expect(page.getByRole("heading", { name: "Upload a legal PDF" })).toBeAttached();
});
