import { expect, test } from "@playwright/test";

const fileId = "44444444-4444-4444-8444-444444444444";
const extractionId = "66666666-6666-4666-8666-666666666666";
const root = "http://127.0.0.1:8000/local-admin/legal";

test.beforeEach(async ({ page }) => {
  await page.route(`${root}/files/${fileId}/overview`, (route) => route.fulfill({ json: {
    file_id: fileId,
    title: "Example Criminal Law Act",
    edition_key: "official-2026",
    original_filename: "criminal-law.pdf",
    page_count: 2,
    source_url: null,
    job: { id: "55555555-5555-4555-8555-555555555555", status: "completed", progress_done: 2, progress_total: 2, error_message: null },
    extractions: [{ id: extractionId, status: "completed", engine_name: "pymupdf", engine_version: "1.26.3", ocr_languages: "eng", config_sha256: "a".repeat(64), output_sha256: "b".repeat(64), page_count: 2, outcomes: { extracted: 1, needs_review: 1 }, created_at: "2026-10-06T00:00:00Z" }],
  } }));
  await page.route(`${root}/extractions/${extractionId}/pages`, (route) => route.fulfill({ json: [
    { page_index: 1, outcome: "extracted", extraction_method: "native", text_length: 15, block_count: 1, table_count: 1, warnings: [] },
    { page_index: 2, outcome: "needs_review", extraction_method: "none", text_length: 0, block_count: 0, table_count: 0, warnings: [{ code: "blank_candidate", severity: "warning", message: "A person must verify this page is blank." }] },
  ] }));
  await page.route(new RegExp(`${root}/extractions/${extractionId}/pages/[12]$`), (route) => {
    const pageIndex = Number(route.request().url().split("/").at(-1));
    return route.fulfill({ json: {
      page_index: pageIndex,
      width_pt: 600,
      height_pt: 800,
      rotation_deg: 0,
      raw_text: pageIndex === 1 ? "Section 1. Title" : "",
      normalized_text: pageIndex === 1 ? "Section 1. Title" : "",
      text_sha256: null,
      extraction_method: pageIndex === 1 ? "native" : "none",
      outcome: pageIndex === 1 ? "extracted" : "needs_review",
      ocr_confidence: null,
      warnings: pageIndex === 1 ? [] : [{ code: "blank_candidate", severity: "warning", message: "A person must verify this page is blank." }],
      table_regions: pageIndex === 1 ? [{
        bbox: { x0: 20, y0: 80, x1: 400, y1: 160 }, row_count: 2,
        column_count: 2, status: "candidate_requires_review",
        rows: [
          [{ text: "Provision", bbox: null }, { text: "Penalty", bbox: null }],
          [{ text: "Section 498", bbox: null }, { text: "Two years", bbox: null }],
        ],
      }] : [],
      blocks: pageIndex === 1 ? [{ id: "77777777-7777-4777-8777-777777777777", ordinal: 1, kind: "paragraph", raw_text: "Section 1. Title", normalized_text: "Section 1. Title", page_char_start: 0, page_char_end: 16, bbox: { x0: 20, y0: 40, x1: 300, y1: 60 }, warnings: [] }] : [],
    } });
  });
  await page.route(new RegExp(`${root}/files/${fileId}/pages/[12]/preview$`), (route) => route.fulfill({
    status: 200,
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==", "base64"),
  }));
  await page.goto(`/admin/ingest/${fileId}`);
});

test("compares each physical PDF page with saved extraction and flags missing text", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Example Criminal Law Act" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Original PDF page" }).getByRole("img")).toBeVisible();
  await expect(page.getByRole("region", { name: "Extracted page text" })).toContainText("Section 1. Title");
  await expect(page.getByText("Saved normalized page text (16 characters)")).toBeVisible();
  await page.getByText("Saved raw page text (16 characters)").click();
  await expect(page.getByText("Saved raw block text")).toBeVisible();
  await expect(page.getByText(`ID 77777777-7777-4777-8777-777777777777`)).toBeVisible();
  await expect(page.getByText("Page text offsets: 0–16")).toBeVisible();
  await page.getByRole("button", { name: /2 needs review/ }).click();
  await expect(page.getByRole("heading", { name: "Page 2 of 2" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Original PDF page" }).getByRole("img")).toHaveAttribute("alt", "Original PDF page 2");
  await expect(page.getByRole("region", { name: "Extracted page text" })).toContainText("blank candidate");
  await expect(page.getByRole("region", { name: "Extracted page text" })).toContainText("No text was captured");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("shows saved table cells separately from the raw page text", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Detected tables saved in database (1)" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Section 498" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Two years" })).toBeVisible();
  await expect(page.getByText("Detected row groups can hold several legal entries", { exact: false })).toBeVisible();
});
