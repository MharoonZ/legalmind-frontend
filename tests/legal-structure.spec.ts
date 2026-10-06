import { expect, test } from "@playwright/test";

const versionId = "33333333-3333-4333-8333-333333333333";
const fileId = "44444444-4444-4444-8444-444444444444";
const extractionId = "66666666-6666-4666-8666-666666666666";
const revisionId = "88888888-8888-4888-8888-888888888888";
const provisionId = "99999999-9999-4999-8999-999999999999";
const blockId = "77777777-7777-4777-8777-777777777777";
const root = "http://127.0.0.1:8000/local-admin/legal";

test("selects completed PDF extractions and queues an unapproved draft", async ({ page }) => {
  await page.route(`${root}/versions/${versionId}/structure-sources`, (route) => route.fulfill({ json: [
    { file_id: fileId, filename: "criminal-law.pdf", page_count: 65, assignment_role: "primary", extraction_id: extractionId, extraction_status: "completed" },
    { file_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", filename: "supplement.pdf", page_count: 12, assignment_role: "supplement", extraction_id: null, extraction_status: "missing" },
  ] }));
  let submitted: unknown = null;
  await page.route(`${root}/versions/${versionId}/revisions`, async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    submitted = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: { revision_id: revisionId, revision_number: 1, job_id: "55555555-5555-4555-8555-555555555555", job_status: "queued", source_count: 1, source_warnings: [] } });
  });
  await page.route(`${root}/revisions/${revisionId}`, (route) => route.fulfill({ json: {
    id: revisionId, revision_number: 1, legal_version_id: versionId, title: "Example Act", edition_key: "official-2026", review_state: "draft", parser_version: "v2", content_sha256: null,
    parser_report: { warnings: [], coverage: null }, job: { id: "55555555-5555-4555-8555-555555555555", status: "queued", progress_done: 0, progress_total: 65, error_message: null }, sources: [], provisions: [],
  } }));
  await page.route(`${root}/revisions/${revisionId}/coverage?*`, (route) => route.fulfill({ json: [] }));
  await page.goto(`/admin/ingest/versions/${versionId}/structure`);
  await expect(page.getByText("criminal-law.pdf")).toBeVisible();
  await expect(page.getByText("supplement.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Build draft structure" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/ingest/revisions/${revisionId}$`));
  expect(submitted).toEqual({ extraction_ids: [extractionId] });
});

test("shows hierarchy, source-page links, coverage, and unresolved warnings", async ({ page }) => {
  await page.route(`${root}/revisions/${revisionId}`, (route) => route.fulfill({ json: {
    id: revisionId, revision_number: 2, legal_version_id: versionId, title: "Example Act", edition_key: "official-2026", review_state: "draft", parser_version: "v2", content_sha256: "a".repeat(64),
    parser_report: { warnings: [{ code: "source_page_unreviewed", message: "Page 2 needs review.", page_index: 2 }], coverage: { provisions: 1, exact_spans: 1, mapped_blocks: 1, ignored_blocks: 0, partial_blocks: 0, unmapped_blocks: 1, total_pages: 2, recorded_pages: 2, total_blocks: 2, unresolved_references: 0 } },
    job: { id: "55555555-5555-4555-8555-555555555555", status: "completed", progress_done: 2, progress_total: 2, error_message: null },
    sources: [{ file_id: fileId, extraction_id: extractionId, filename: "act.pdf", role: "primary", page_count: 2 }],
    provisions: [{ id: provisionId, parent_id: null, kind: "section", label: "19A", reference_path: `f:${fileId}/s:19A`, ordinal: 1, heading: "Power to act", text_length: 30, span_count: 1 }],
  } }));
  await page.route(`${root}/revisions/${revisionId}/coverage?*`, (route) => route.fulfill({ json: [
    { file_id: fileId, page_index: 2, block_id: blockId, block_ordinal: 3, status: "unmapped", reason: "no_provision_span", text_preview: "Unmapped source" },
  ] }));
  await page.route(`${root}/revisions/${revisionId}/provisions/${provisionId}`, (route) => route.fulfill({ json: {
    id: provisionId, kind: "section", label: "19A", reference_path: `f:${fileId}/s:19A`, heading: "Power to act", own_text: "19A. Power to act. Source words.",
    spans: [{ file_id: fileId, extraction_id: extractionId, page_index: 2, block_id: blockId, block_ordinal: 3, provision_char_start: 0, provision_char_end: 30, block_char_start: 0, block_char_end: 30, mapping_quality: "exact", source_text: "19A. Power to act. Source words." }], references: [],
  } }));
  await page.goto(`/admin/ingest/revisions/${revisionId}`);
  await expect(page.getByRole("heading", { name: "Example Act" })).toBeVisible();
  await expect(page.getByText("unapproved parser draft")).toBeVisible();
  await page.getByRole("button", { name: /section 19A/i }).click();
  await expect(page.getByText("19A. Power to act. Source words.").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Compare with original PDF" })).toHaveAttribute("href", `/admin/ingest/${fileId}?page=2&block=${blockId}`);
  await expect(page.getByText("no_provision_span")).toBeVisible();
  await expect(page.getByText("Page 2 needs review.")).toBeVisible();
  await expect(page.getByRole("button", { name: /approve/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
