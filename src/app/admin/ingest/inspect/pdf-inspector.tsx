"use client";

import Link from "next/link";
import {ThemeToggle} from "@/components/platform/theme";
import { useEffect, useState } from "react";
import { inspectionRequest, LEGAL_API, type Document, type Extraction, type PageDetail, type ExtractionWarning } from "@/lib/legal-inspection";

function useResource<T>(path: string | null, refresh: number) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key: "" });
  const key = `${path}:${refresh}`;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    inspectionRequest<T>(path, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ key, data }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setState({ key, error: error instanceof Error ? error.message : "Cannot reach the local backend." }); });
    return () => controller.abort();
  }, [path, key]);
  return state.key === key ? state : { key };
}

function Warnings({ warnings }: { warnings: ExtractionWarning[] }) {
  return warnings.length ? <ul className="space-y-2 text-sm text-amber-950">{warnings.map((warning, i) =>
    <li key={`${warning.code}-${i}`} className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <strong className="block break-words">{warning.code.replaceAll("_", " ")}</strong>{warning.message}
    </li>)}</ul> : null;
}

const control = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-40";

function OriginalPreview({ fileId, page, refresh }: { fileId: string; page: number; refresh: number }) {
  const [error, setError] = useState(false);
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3">
    {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">Original page unavailable. The PDF may be missing from this machine, damaged, or different from its registered hash.</p>}
    {/* The backend renders original bytes. Do not proxy/cache this local image through Next's image optimizer. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`${LEGAL_API}/documents/${encodeURIComponent(fileId)}/pages/${page}/preview?refresh=${refresh}`}
      alt={`Original PDF page ${page}`} onError={() => setError(true)} onLoad={() => setError(false)}
      className="h-auto w-full bg-white" />
  </div>;
}

export default function PdfInspector({ initialFileId }: { initialFileId: string }) {
  const [refresh, setRefresh] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selectedFile, setFile] = useState(initialFileId);
  const [selectedExtraction, setExtraction] = useState("");
  const [pageIndex, setPage] = useState(1);
  const [showRaw, setRaw] = useState(false);
  const documents = useResource<Document[]>(`/documents?limit=25&offset=${offset}`, refresh);
  const fileId = selectedFile || documents.data?.[0]?.file_id || "";
  const document = useResource<Document>(fileId ? `/documents/${encodeURIComponent(fileId)}` : null, refresh);
  const extractionId = selectedExtraction || document.data?.extractions[0]?.id || "";
  const extraction = useResource<Extraction>(extractionId ? `/extractions/${encodeURIComponent(extractionId)}` : null, refresh);
  const page = useResource<PageDetail>(extractionId && extraction.data?.pages.some((p) => p.page_index === pageIndex)
    ? `/extractions/${encodeURIComponent(extractionId)}/pages/${pageIndex}` : null, refresh);
  const total = Math.max(document.data?.registered_page_count || 1, ...(extraction.data?.pages.map((p) => p.page_index) ?? []));
  const pageRecorded = extraction.data?.pages.some((p) => p.page_index === pageIndex);
  const job = document.data?.jobs[0];
  const errors = [documents.error, document.error, extraction.error, page.error].filter(Boolean);

  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><Link href="/admin/ingest" className="text-sm font-semibold text-teal-800 hover:underline">← PDF registration</Link>
          <h1 className="mt-2 text-3xl font-bold">PDF extraction inspector</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Compare every original page with its machine transcription. Processing completion does not mean that the text is correct or approved.</p></div>
        <button className={control} onClick={() => setRefresh((n) => n + 1)}>Refresh</button>
      <ThemeToggle /></header>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Local inspection only. Human verification is not performed by this screen. A textless page is never automatically marked blank.</div>
      {errors.map((error, i) => <p key={i} role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</p>)}
      {!documents.data && !documents.error && <p role="status">Loading documents…</p>}
      {extractionId && !extraction.data && !extraction.error && <p role="status">Loading extraction status…</p>}
      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <div><label htmlFor="document" className="mb-2 block text-sm font-semibold">Document</label>
          <select id="document" className={`${control} w-full min-w-0`} value={fileId} onChange={(event) => { setFile(event.target.value); setExtraction(""); setPage(1); }}>
            {!documents.data?.length && <option value={fileId}>{document.data?.filename || "No documents available"}</option>}
            {fileId && documents.data?.length && !documents.data.some((d) => d.file_id === fileId) ? <option value={fileId}>{document.data?.filename || fileId}</option> : null}
            {documents.data?.map((doc) => <option key={doc.file_id} value={doc.file_id}>{doc.titles[0] || doc.filename}</option>)}
          </select>
          <div className="mt-2 flex gap-3"><button className="text-xs text-teal-800 disabled:opacity-40" disabled={offset === 0} onClick={() => setOffset((n) => Math.max(0, n - 25))}>Previous documents</button><button className="text-xs text-teal-800 disabled:opacity-40" disabled={!documents.data || documents.data.length < 25} onClick={() => setOffset((n) => n + 25)}>More documents</button></div>
        </div>
        <div><label htmlFor="extraction" className="mb-2 block text-sm font-semibold">Extraction run</label>
          <select id="extraction" className={`${control} w-full min-w-0`} disabled={!document.data?.extractions.length} value={extractionId}
            onChange={(event) => { setExtraction(event.target.value); setPage(1); }}>
            {!document.data?.extractions.length && <option value="">No extraction started</option>}
            {document.data?.extractions.map((run) => <option key={run.id} value={run.id}>{run.status} · {new Date(run.created_at).toLocaleString()}</option>)}
          </select>
        </div>
        {document.data && <div className="sm:col-span-2"><p className="break-words text-sm font-semibold">{document.data.filename}</p>
          <p className="mt-1 break-all text-xs text-slate-500">File ID: {fileId}</p>
          {job && <p className="mt-2 text-sm">Job: <strong>{job.status}</strong> · {job.progress_done} / {job.progress_total ?? "unknown"} page outcomes{job.error && <span className="ml-2 font-semibold text-red-800">Error: {job.error}</span>}</p>}
        </div>}
      </section>
      {document.data && !document.data.extractions.length && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4">Extraction has not started. Run the separate worker for this document&apos;s queued job, then refresh. Its pages are not yet processed or verified.</p>}
      {extraction.data && <section aria-label="Extraction status" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[
          ["Registered pages", extraction.data.total], ["Processed outcomes", extraction.data.processed],
          ["Failed pages", extraction.data.failed], ["Needs-review pages", extraction.data.needs_review],
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-600">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>)}</div>
        <p className="text-xs leading-5 text-slate-600">Processed counts stored page outcomes, including failures. Failed and needs-review are separate counts. Text was returned on {extraction.data.with_text} pages; this does not establish accuracy.</p>
        <div role="status" className={`rounded-xl border p-4 text-sm ${extraction.data.coverage_complete ? "border-teal-200 bg-teal-50" : "border-red-200 bg-red-50 text-red-900"}`}>
          <strong>{extraction.data.coverage_complete ? "All registered page outcomes are recorded. Human review is still required." : "Incomplete or inconsistent coverage — extraction is not ready for approval."}</strong>
          <p className="mt-1">Processing status: {extraction.data.status}. {extraction.data.output_sha256 ? "Output hash stored." : "Output hash not yet stored."}</p>
          {extraction.data.missing_pages.length > 0 && <p className="mt-1 break-words">Missing pages: {extraction.data.missing_pages.join(", ")}</p>}
          {extraction.data.extra_pages.length > 0 && <p className="mt-1 break-words">Unregistered physical pages: {extraction.data.extra_pages.join(", ")}</p>}
          {(extraction.data.failed > 0 || extraction.data.needs_review > 0) && <p className="mt-2 font-semibold">Failed or review-required pages remain unresolved.</p>}
        </div>
        <details className="rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer font-semibold">Page outcomes and extraction settings</summary>
          <p className="my-3 break-words text-xs">{extraction.data.engine} {extraction.data.engine_version} · OCR: {extraction.data.ocr_engine || "disabled"} · Languages: {extraction.data.ocr_languages || "none"}</p>
          <p className="my-2 break-all font-mono text-xs">Configuration hash: {extraction.data.config_sha256}</p>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr><th className="py-2">Page</th><th>Method</th><th>Outcome</th><th>Characters</th></tr></thead><tbody>
            {extraction.data.pages.map((p) => <tr key={p.page_index} className="border-t border-slate-100"><td className="py-2"><button className="font-semibold text-teal-800 underline" onClick={() => setPage(p.page_index)}>{p.page_index}</button></td><td>{p.method}</td><td>{p.outcome.replaceAll("_", " ")}</td><td>{p.characters}</td></tr>)}
          </tbody></table></div>
        </details>
      </section>}
      {fileId && document.data && <section className="space-y-4">
        <nav aria-label="PDF page navigation" className="flex flex-wrap items-center gap-3">
          <button className={control} disabled={pageIndex <= 1} onClick={() => setPage((n) => n - 1)}>Previous page</button>
          <label className="text-sm">Page <select aria-label="Page number" className={control} value={pageIndex} onChange={(event) => setPage(Number(event.target.value))}>
            {Array.from({ length: total }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select> of {total}</label>
          <button className={control} disabled={pageIndex >= total} onClick={() => setPage((n) => n + 1)}>Next page</button>
        </nav>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className="min-w-0"><h2 className="mb-3 text-lg font-bold">Original PDF · Page {pageIndex}</h2>
            <OriginalPreview key={`${fileId}-${pageIndex}-${refresh}`} fileId={fileId} page={pageIndex} refresh={refresh} />
          </section>
          <section className="min-w-0 space-y-3"><h2 className="text-lg font-bold">Extracted text · Page {pageIndex}</h2>
            {!pageRecorded && (!extractionId || extraction.data) && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4">This page has no recorded extraction outcome yet. No text here does not mean the original is blank.</p>}
            {pageRecorded && !page.data && !page.error && <p role="status">Loading page text…</p>}
            {page.data && <>
              <p className="text-sm">Method: <strong>{page.data.method}</strong> · Outcome: <strong>{page.data.outcome.replaceAll("_", " ")}</strong></p>
              <Warnings warnings={page.data.warnings} />
              {!page.data.normalized_text.trim() && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">No extracted text. Inspect the original image and OCR warnings.</p>}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showRaw} onChange={(event) => setRaw(event.target.checked)} />Show raw extracted text</label>
              <pre data-testid="page-text" className="max-h-[48rem] min-h-32 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-4 text-sm leading-7">{showRaw ? page.data.raw_text : page.data.normalized_text}</pre>
              <details className="rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer font-semibold">Ordered blocks ({page.data.blocks.length}) and bounding boxes</summary>
                <p className="my-3 text-xs text-slate-500">Coordinates use points on the rotated original page. Block order is geometric and may need review for columns or tables.</p>
                <ol className="space-y-3">{page.data.blocks.map((block) => <li key={block.ordinal} className="border-t border-slate-100 pt-3 text-xs">
                  <strong>Block {block.ordinal} · {block.kind}</strong><p className="mt-1 whitespace-pre-wrap break-words">{block.text || "Image or empty block"}</p>
                  {block.bbox && <p className="mt-2 font-mono">Box: {block.bbox.x0}, {block.bbox.y0} → {block.bbox.x1}, {block.bbox.y1}</p>}
                  {block.start !== null && <p>Text offsets: {block.start}–{block.end}</p>}<Warnings warnings={block.warnings} />
                </li>)}</ol>
              </details>
            </>}
          </section>
        </div>
      </section>}
    </div>
  </main>;
}
