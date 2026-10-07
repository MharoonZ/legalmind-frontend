import { expect, test } from "@playwright/test";

const root = "http://127.0.0.1:8000/local-admin/legal";
const versionId = "33333333-3333-4333-8333-333333333333";
const fileId = "44444444-4444-4444-8444-444444444444";
const extractionId = "66666666-6666-4666-8666-666666666666";
const revisionId = "88888888-8888-4888-8888-888888888888";
const provisionId = "99999999-9999-4999-8999-999999999999";
const noteId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("review button opens a simple PDF-versus-database check", async ({ page }) => {
  await page.route(`${root}/uploads`, (route) => route.fulfill({ json: [{
    jurisdiction_id: "11111111-1111-4111-8111-111111111111", instrument_id: "22222222-2222-4222-8222-222222222222",
    legal_version_id: versionId, file_id: fileId, job_id: "55555555-5555-4555-8555-555555555555",
    canonical_title: "Example Ordinance", edition_key: "edition-1", original_filename: "94.pdf",
    sha256: "a".repeat(64), page_count: 2, job_status: "completed", already_registered: true, created_at: "2026-10-07T00:00:00Z",
  }] }));
  await page.route(`${root}/versions/${versionId}/revisions`, (route) => route.fulfill({ json: [
    { id: revisionId, revision_number: 1, review_state: "draft", job_status: "completed" },
  ] }));
  await page.route(`${root}/revisions/${revisionId}`, (route) => route.fulfill({ json: {
    id: revisionId, title: "Example Ordinance", edition_key: "edition-1", review_state: "draft",
    sources: [{ file_id: fileId, extraction_id: extractionId, filename: "94.pdf", page_count: 2 }],
  } }));
  await page.route(`${root}/revisions/${revisionId}/audit`, (route) => route.fulfill({ json: {
    revision_id: revisionId, provision_count: 2, coverage_counts: { mapped: 2 },
    findings: [
      { code: "possible_number_gap", severity: "warning", message: "No saved section node for number 10 between 9 and 11." },
      { code: "no_operative_structure", severity: "error", message: "No operative structure was identified." },
    ],
  } }));
  await page.route(`${root}/revisions/${revisionId}/relationships`, (route) => route.fulfill({ json: {
    revision_id: revisionId,
    notice: "Automatically proposed from draft source text. Not verified legal effect, current applicability, or resolved target provisions.",
    candidates: [{ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", relation_kind: "cites", status: "proposed",
      source_reference_path: "s:9", page_index: 1, evidence_text: "The Example Act, 1900",
      target_title: "The Example Act, 1900", target_reference: "section 2", candidate_instrument_id: fileId }],
  } }));
  await page.route(`${root}/extractions/${extractionId}/pages`, (route) => route.fulfill({ json: [
    { page_index: 1, outcome: "extracted", warnings: [] },
    { page_index: 2, outcome: "needs_review", warnings: [{ code: "blank_candidate", message: "Check this page." }] },
  ] }));
  await page.route(new RegExp(`${root}/revisions/${revisionId}/extractions/${extractionId}/pages/[12]/audit$`), (route) => {
    const number = Number(route.request().url().split("/").at(-2));
    return route.fulfill({ json: {
      file_id: fileId, extraction_id: extractionId, page_index: number,
      outcome: number === 1 ? "extracted" : "needs_review", extraction_method: "native",
      raw_text: number === 1 ? "Raw Section 9\n1Example amendment note" : "", normalized_text: number === 1 ? "Section 9 saved text\n1Example amendment note" : "",
      warnings: number === 1 ? [] : [{ code: "blank_candidate", message: "Check this page." }],
      blocks: number === 1 ? [{ id: "77777777-7777-4777-8777-777777777777", ordinal: 1,
        normalized_text: "Section 9 saved text", coverage_status: "mapped", coverage_reason: "provision_span",
        spans: [{ provision_id: provisionId, reference_path: "s:9", kind: "section", label: "9",
          heading: "Example heading", own_text: "Section 9 saved text", provision_char_start: 0,
          block_char_start: 0, block_char_end: 20 }],
        note_links: [{ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", marker_label: "1",
          marker_text: "1", block_char_start: 0, block_char_end: 1,
          note_provision_id: noteId, note_reference_path: "source-note:1",
          note_text: "1Example amendment note", target_provision_id: provisionId,
          target_reference_path: "s:9", target_kind: "section", target_label: "9" }],
      }, { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", ordinal: 2,
        normalized_text: "1Example amendment note", coverage_status: "mapped", coverage_reason: "provision_span",
        spans: [{ provision_id: noteId, reference_path: "source-note:1", kind: "other", label: "1",
          heading: "Source note 1", own_text: "1Example amendment note", provision_char_start: 0,
          block_char_start: 0, block_char_end: 23 }] }] : [],
    } });
  });
  await page.route(new RegExp(`${root}/files/${fileId}/pages/[12]/preview$`), (route) => route.fulfill({
    status: 200, contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==", "base64"),
  }));

  await page.goto("/admin/ingest");
  await expect(page.getByRole("region", { name: "Review saved documents" })).toContainText("Example Ordinance");
  await page.getByRole("link", { name: "Review saved data" }).click();
  await expect(page).toHaveURL(new RegExp(`/versions/${versionId}/review\\?file=${fileId}$`));
  await expect(page.getByRole("heading", { name: "Review saved data" })).toBeVisible();
  await expect(page.getByRole("region", { name: "What needs checking" })).toContainText("Possible missing section number");
  await expect(page.getByRole("region", { name: "What needs checking" }).getByRole("alert")).toContainText("do not approve or use this draft for search");
  await expect(page.getByRole("region", { name: "Cross-law references" })).toContainText("Possible catalogue match; not verified");
  await expect(page.getByRole("region", { name: "Original PDF" }).getByRole("img")).toBeVisible();
  await expect(page.getByRole("region", { name: "Saved page text" })).toContainText("Section 9 saved text");
  await expect(page.getByRole("region", { name: "Saved legal sections" })).toContainText("Section 9 saved text");
  await expect(page.getByRole("region", { name: "Saved legal sections" })).toContainText("Saved hierarchy: Section 9");
  await expect(page.getByRole("region", { name: "Saved legal sections" })).not.toContainText("Example amendment note");
  await expect(page.getByRole("region", { name: "Saved source notes" })).toContainText("Source note 1");
  await expect(page.getByRole("region", { name: "Saved source notes" })).toContainText("Example amendment note");
  await expect(page.getByRole("region", { name: "Saved source notes" })).toContainText("Marker 1 → Section 9");
  await page.getByRole("navigation", { name: "Choose a PDF page" }).getByRole("button", { name: "2" }).click();
  await expect(page.getByText("Check this page.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Saved legal sections" })).toContainText("No provision is linked to this page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
