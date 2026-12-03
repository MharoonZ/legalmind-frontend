/**
 * Legal library (admin document ingestion) with a mocked backend.
 * Synthetic data for UI behaviour only; the pipeline itself is tested in the backend.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const ID = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const admin = { id: ID(9), name: "Ayesha Admin", email: "admin@example.com", role: "admin", city: "" };
const category = { id: ID(1), slug: "family-law", name: "Family Law", description: null, parent_id: null, law_count: 2 };
const jurisdiction = { id: ID(2), code: "PK-PB", name: "Punjab, Pakistan" };

function doc(n: number, title: string, stage: string, status: string, extra: Record<string, unknown> = {}) {
  return {
    id: ID(n), title, instrument_type: "act", citation_key: "key-" + n, edition_key: "local-source-" + n,
    jurisdiction_id: jurisdiction.id, jurisdiction_name: jurisdiction.name, mode: "automatic", metadata_confirmed: true,
    ingest_batch_id: null, archived_at: null, created_at: "2026-11-30T10:00:00Z", publication_date: null,
    effective_from: null, effective_to: null, file_count: 1, page_count: 12, byte_size: 120000, filename: `law-${n}.pdf`,
    file_id: ID(n), ext_done: 0, ext_total: 0, ext_error: null, page_issues: 0, revision_id: ID(n), revision_number: 1,
    review_state: "approved", structure_error: null, auto_review: null, provision_count: 30, revision_stale: false,
    chunk_set_id: ID(n), chunk_count: 24, chunk_error: null, embed_error: null, embed_done: null, embed_total: null,
    embedded_count: 24, live_revision_id: null, categories: ["Family Law"], category_ids: [category.id],
    stage, status, published: status === "published", update_pending: false, ...extra,
  };
}
const ready = doc(3, "The Family Courts Act, 1964", "publication", "ready");
const failed = doc(4, "The Guardians and Wards Act, 1890", "embeddings", "failed", { embedded_count: 0, embed_error: "RuntimeError: encoder out of memory" });
const overview = {
  totals: { documents: 2, published: 0, pages: 24, chunks: 48 },
  by_status: { queued: 0, processing: 0, needs_review: 0, failed: 1, ready: 1, published: 0, archived: 0 },
  by_stage: { upload: {}, extraction: {}, structure: {}, chunks: {}, embeddings: { failed: 1 }, publication: { ready: 1 } },
  by_category: [{ id: category.id, name: "Family Law", documents: 2, published: 0, failed: 1, needs_review: 0 }],
  queue: [], worker: { mode: "inline", running: true, last_job_activity: null, oldest_queued: null, auto_approve: "warnings", max_upload_mb: 100, max_pages: 2000 },
  active_publication: null, recent: [], failures: [], batches: [],
};

async function mock(page: Page, routes: Record<string, (route: Route) => unknown> = {}) {
  await page.route("**/api/platform/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/platform", "");
    if (routes[path]) return routes[path](route);
    if (path === "/auth/me") return route.fulfill({ json: admin });
    if (path === "/notifications/count") return route.fulfill({ json: { unread: 0, messages: 0, hiring: 0 } });
    if (path === "/realtime-ticket") return route.fulfill({ json: { ticket: "synthetic" } });
    if (path === "/admin/corpus/overview") return route.fulfill({ json: overview });
    if (path === "/admin/corpus/categories") return route.fulfill({ json: { categories: [category], jurisdictions: [jurisdiction] } });
    if (path === "/admin/corpus/documents") {
      const status = url.searchParams.get("status");
      const rows = [ready, failed].filter((d) => !status || d.status === status);
      return route.fulfill({ json: { total: rows.length, documents: rows } });
    }
    return route.fulfill({ status: 404, json: { detail: "Not Found" } });
  });
}

test("the overview counts lead to the matching documents", async ({ page }) => {
  await mock(page);
  await page.goto("/admin/library");
  await expect(page.getByRole("heading", { name: "Legal library" })).toBeVisible();
  await expect(page.getByText("Pipeline by stage")).toBeVisible();
  await page.getByRole("button", { name: "1 failed at Embeddings" }).click();
  await expect(page.getByRole("link", { name: failed.title })).toBeVisible();
  await expect(page.getByRole("link", { name: ready.title })).toHaveCount(0);
  await expect(page.getByLabel("Status")).toHaveValue("failed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a bulk upload sends each PDF separately and one failure does not stop the rest", async ({ page }) => {
  const sent: string[] = [];
  await mock(page, {
    "/admin/corpus/uploads": async (route) => {
      const body = route.request().postDataBuffer()?.toString("latin1") || "";
      const name = /filename="([^"]+)"/.exec(body)?.[1] || "";
      sent.push(name);
      expect(body).toContain(category.id);
      expect(body).toContain('name="mode"\r\n\r\nmanual');
      if (name === "broken.pdf") return route.fulfill({ status: 422, json: { detail: "The PDF is damaged or unreadable." } });
      return route.fulfill({ status: 201, json: { duplicate: false, existing_law: false, title_source: "document_text", document: ready } });
    },
  });
  await page.goto("/admin/library");
  await page.getByRole("button", { name: "Upload PDFs" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /Manual review/ }).check();
  const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 synthetic") });
  await dialog.locator('input[type="file"]').setInputFiles([pdf("one.pdf"), pdf("broken.pdf"), pdf("two.pdf"), { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") }]);
  await expect(dialog.getByText("1 file was skipped")).toBeVisible();
  await dialog.getByRole("button", { name: "Upload 3 files" }).click();
  await expect(dialog.getByText("2 of 3 uploaded · 1 failed")).toBeVisible();
  await expect(dialog.getByText("The PDF is damaged or unreadable.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Retry 1 failed" })).toBeVisible();
  expect(sent.sort()).toEqual(["broken.pdf", "one.pdf", "two.pdf"]);
});

test("a failed stage shows its error and can be retried from the document", async ({ page }) => {
  let retried = false;
  const detail = (d: typeof failed) => ({ ...d, actions: d.status === "failed" ? ["edit", "retry", "rebuild_chunks", "archive"] : ["edit"], files: [], revisions: [], history: [], embedding_profile: { name: "bge-m3-v1", model: "BAAI/bge-m3", dimension: 1024 } });
  await mock(page, {
    [`/admin/corpus/documents/${failed.id}`]: (route) => route.fulfill({ json: detail(retried ? { ...failed, status: "queued", embed_error: null } : failed) }),
    [`/admin/corpus/documents/${failed.id}/action`]: (route) => {
      expect(route.request().postDataJSON()).toEqual({ action: "retry" });
      retried = true;
      return route.fulfill({ json: detail({ ...failed, status: "queued" }) });
    },
  });
  await page.goto(`/admin/library/${failed.id}`);
  await expect(page.getByRole("heading", { name: failed.title })).toBeVisible();
  await expect(page.getByText("Embeddings failed")).toBeVisible();
  await expect(page.getByText("RuntimeError: encoder out of memory")).toBeVisible();
  await page.locator("#main").getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Embeddings: queued")).toBeVisible();
});

test("the provisions appear before the slower audit has finished", async ({ page }) => {
  const draft = doc(5, "The Brick Kilns Act, 2016", "structure", "needs_review", { review_state: "draft", chunk_set_id: null, chunk_count: null, embedded_count: 0 });
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await mock(page, {
    [`/admin/corpus/documents/${draft.id}`]: (route) => route.fulfill({ json: { ...draft, actions: ["edit", "approve_structure", "reject_structure"], files: [], revisions: [], history: [], embedding_profile: { name: "bge-m3-v1", model: "BAAI/bge-m3", dimension: 1024 } } }),
    [`/admin/corpus/revisions/${draft.revision_id}`]: (route) => route.fulfill({ json: { id: draft.revision_id, revision_number: 1, review_state: "draft", content_sha256: "a".repeat(64), job: { status: "completed", error_message: null }, provisions: [{ id: ID(6), parent_id: null, kind: "section", label: "1", heading: "Short title", source_status: null, text_length: 40 }] } }),
    [`/admin/corpus/revisions/${draft.revision_id}/check`]: async (route) => {
      await held;
      return route.fulfill({ json: { hard_blockers: [], can_approve: true, findings: [{ code: "source_page_needs_review", severity: "error", message: "Page 3 needs source inspection.", reference_path: null }], error_count: 1, warning_count: 0, page_review: [], content_sha256: "a".repeat(64) } });
    },
  });
  await page.goto(`/admin/library/${draft.id}#structure`);
  await expect(page.getByText("Short title")).toBeVisible();
  await expect(page.getByRole("status", { name: "Running the audit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve structure" })).toBeDisabled();
  release();
  await expect(page.getByText("Page 3 needs source inspection.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve structure" })).toBeEnabled();
});
