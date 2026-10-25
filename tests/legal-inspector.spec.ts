import { expect, test, type Page } from "@playwright/test";

// These responses and preview image are fixtures, NOT the Punjab pilot.
const api = "http://127.0.0.1:8000/local-admin/legal/inspection";
const fileId = "11111111-1111-4111-8111-111111111111";
const extractionId = "22222222-2222-4222-8222-222222222222";
const warnings = [{ code: "tesseract_missing", message: "Required OCR could not be completed." }];
const pageOne = {
  id: "page-one", extraction_id: extractionId, page_index: 1, method: "native", outcome: "extracted",
  characters: 50, warnings: [], width_pt: 595, height_pt: 842, rotation_deg: 0, ocr_confidence: null,
  raw_text: "Synthetic page one.  \n<script>text, not executable</script>",
  normalized_text: "Synthetic page one.\n<script>text, not executable</script>", text_sha256: "c".repeat(64),
  blocks: [{ ordinal: 1, kind: "other", raw_text: "Synthetic page one.", text: "Synthetic page one.",
    bbox: { x0: 35, y0: 50, x1: 200, y1: 70, space: "rotated_page_points" }, start: 0, end: 19, warnings: [] }],
};
const pageTwo = { ...pageOne, id: "page-two", page_index: 2, method: "none", outcome: "failed",
  characters: 0, raw_text: "", normalized_text: "", warnings, blocks: [] };
const documentFixture = {
  file_id: fileId, filename: "synthetic-inspector-fixture.pdf", titles: ["Synthetic inspection fixture"],
  registered_page_count: 6, sha256: "a".repeat(64),
  jobs: [{ id: "job-one", status: "running", progress_done: 2, progress_total: 6, error: null }],
  extractions: [{ id: extractionId, status: "running", created_at: "2026-10-06T09:00:00Z", engine: "PyMuPDF", engine_version: "1.26.3" }],
};
const extraction = {
  id: extractionId, file_id: fileId, status: "running", engine: "PyMuPDF", engine_version: "1.26.3",
  ocr_engine: "Tesseract unavailable", ocr_languages: "eng", config_sha256: "b".repeat(64), output_sha256: null,
  total: 6, processed: 2, failed: 1, needs_review: 0, with_text: 1, missing_pages: [3, 4, 5, 6], extra_pages: [],
  coverage_complete: false, human_review: "not_evaluated", pages: [pageOne, pageTwo],
};

async function fixtures(page: Page, options: { queued?: boolean; missingPreview?: boolean; completed?: boolean } = {}) {
  const doc = options.queued ? { ...documentFixture, extractions: [], jobs: [{ ...documentFixture.jobs[0], status: "queued", progress_done: 0 }] } : documentFixture;
  const run = options.completed ? { ...extraction, status: "completed", total: 2, processed: 2,
    missing_pages: [], output_sha256: "d".repeat(64), coverage_complete: true } : extraction;
  await page.route(`${api}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/local-admin/legal/inspection", "");
    if (path.endsWith("/preview")) {
      if (options.missingPreview) return route.fulfill({ status: 404 });
      // A clearly labelled image fixture for UI layout; real PNG rendering is tested in Python.
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842"><rect width="595" height="842" fill="white"/><text x="35" y="60">Synthetic original-page preview fixture</text></svg>' });
    }
    if (path === "/documents") return route.fulfill({ json: [doc] });
    if (path === `/documents/${fileId}`) return route.fulfill({ json: doc });
    if (path === `/extractions/${extractionId}`) return route.fulfill({ json: run });
    if (path.endsWith("/pages/1")) return route.fulfill({ json: pageOne });
    if (path.endsWith("/pages/2")) return route.fulfill({ json: pageTwo });
    return route.fulfill({ status: 404 });
  });
}

test("shows original beside text, incomplete coverage, offsets and escaped text", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await fixtures(page);
  await page.goto("/admin/ingest/inspect");
  await expect(page.getByRole("heading", { name: "PDF extraction inspector" })).toBeVisible();
  await expect(page.getByText("Missing pages: 3, 4, 5, 6")).toBeVisible();
  await expect(page.getByTestId("page-text")).toHaveText(pageOne.normalized_text);
  await expect(page.getByAltText("Original PDF page 1")).toBeVisible();
  await expect(page.getByAltText("Original PDF page 1")).toHaveJSProperty("naturalWidth", 595);
  await page.getByLabel("Show raw extracted text").check();
  await expect(page.getByTestId("page-text")).toHaveText(pageOne.raw_text);
  await page.getByText("Ordered blocks (1) and bounding boxes").click();
  await expect(page.getByText("Block 1 · other")).toBeVisible();
  await expect(page.getByText("Box: 35, 50 → 200, 70")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("navigates failed and unprocessed pages without hiding OCR failure", async ({ page }) => {
  await fixtures(page);
  await page.goto(`/admin/ingest/inspect?file=${fileId}`);
  await expect(page.getByTestId("page-text")).toHaveText(pageOne.normalized_text);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("tesseract missing", { exact: true })).toBeVisible();
  await expect(page.getByText("No extracted text. Inspect the original image and OCR warnings.")).toBeVisible();
  await expect(page.getByAltText("Original PDF page 2")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText(/This page has no recorded extraction outcome yet/)).toBeVisible();
  await expect(page.getByTestId("page-text")).toHaveCount(0);
  await page.getByLabel("Page number").selectOption("1");
  await expect(page.getByTestId("page-text")).toHaveText(pageOne.normalized_text);
});

test("a completed run with failed pages still requires human review", async ({ page }) => {
  await fixtures(page, { completed: true });
  await page.goto("/admin/ingest/inspect");
  await expect(page.getByText("All registered page outcomes are recorded. Human review is still required.")).toBeVisible();
  await expect(page.getByText("Failed or review-required pages remain unresolved.")).toBeVisible();
});

test("queued extraction and missing original have clear messages", async ({ page }) => {
  await fixtures(page, { queued: true, missingPreview: true });
  await page.goto("/admin/ingest/inspect");
  await expect(page.getByText(/Extraction has not started. Run the separate worker/)).toBeVisible();
  await expect(page.getByText(/Original page unavailable/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Extraction status" })).toHaveCount(0);
});

test("backend errors recover using Refresh and explain access restrictions", async ({ page }) => {
  await fixtures(page);
  await page.route(`${api}/documents?**`, (route) => route.fulfill({ status: 403 }));
  await page.goto("/admin/ingest/inspect");
  await expect(page.locator("main [role=alert]")).toContainText("origin is not allowed");
  await page.unroute(`${api}/documents?**`);
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByTestId("page-text")).toHaveText(pageOne.normalized_text);
});

test("slow page requests show loading and old responses cannot overwrite navigation", async ({ page }) => {
  await fixtures(page);
  let release: () => void = () => {};
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  await page.route(`${api}/extractions/${extractionId}/pages/1`, async (route) => {
    await delayed;
    await route.fulfill({ json: pageOne }).catch(() => {});
  });
  await page.goto("/admin/ingest/inspect");
  await expect(page.getByText("Loading page text…")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("tesseract missing", { exact: true })).toBeVisible();
  release();
  await expect(page.getByTestId("page-text")).toHaveText("");
  await expect(page.getByRole("heading", { name: "Extracted text · Page 2" })).toBeVisible();
});
