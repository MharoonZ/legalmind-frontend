/* eslint-disable @next/next/no-img-element -- previews are private, dynamic PNGs from the local FastAPI server */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Warning = { code: string; message: string; severity: string };
type Job = { id: string; status: string; progress_done: number; progress_total: number | null; error_message: string | null };
type Extraction = {
  id: string; status: string; engine_name: string; engine_version: string;
  ocr_languages: string | null; config_sha256: string; output_sha256: string | null;
  page_count: number; outcomes: Record<string, number>; created_at: string;
};
type Overview = {
  file_id: string; title: string; edition_key: string | null; original_filename: string;
  page_count: number; source_url: string | null; job: Job | null; extractions: Extraction[];
};
type PageSummary = {
  page_index: number; outcome: string; extraction_method: string;
  text_length: number; block_count: number; table_count: number; warnings: Warning[];
  review_decision: string | null;
};
type TableRegion = {
  bbox: { x0: number; y0: number; x1: number; y1: number };
  row_count: number; column_count: number; status: string;
  rows: ({ text: string | null; bbox: { x0: number; y0: number; x1: number; y1: number } | null }[])[];
  atomic_rows?: { source_row_index: number; item_index: number; row_type: string; cells: (string | null)[] }[];
  reviewed_by?: string; review_note?: string;
};
type Block = {
  id: string; ordinal: number; kind: string; raw_text: string; normalized_text: string;
  page_char_start: number | null; page_char_end: number | null;
  bbox: { x0: number; y0: number; x1: number; y1: number } | null; warnings: Warning[];
};
type PageDetail = {
  page_index: number; width_pt: number | null; height_pt: number | null;
  rotation_deg: number | null; raw_text: string; normalized_text: string;
  text_sha256: string | null; extraction_method: string; outcome: string;
  ocr_confidence: number | null; warnings: Warning[]; table_regions: TableRegion[]; blocks: Block[];
  review_decision: string | null; review_reason: string | null;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const ROOT = `${API_BASE}/local-admin/legal`;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Inspector request failed (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}

function statusTone(status: string): string {
  if (status === "failed") return "border-red-200 bg-red-50 text-red-900";
  if (status === "extracted" || status === "completed" || status === "verified_blank") return "border-emerald-200 bg-emerald-50 text-emerald-900";
  return "border-amber-200 bg-amber-50 text-amber-900";
}

function WarningList({ items }: { items: Warning[] }) {
  if (items.length === 0) return null;
  return <ul className="space-y-2">{items.map((item, index) => <li key={`${item.code}-${index}`} className={`rounded-lg border px-3 py-2 text-xs leading-5 ${item.severity === "error" ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-950"}`}><span className="font-bold">{item.code.replaceAll("_", " ")}: </span>{item.message}</li>)}</ul>;
}

export default function ExtractionInspector({ fileId, initialPageIndex = 1, initialBlockId = null }: {
  fileId: string; initialPageIndex?: number; initialBlockId?: string | null;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [selectedExtraction, setSelectedExtraction] = useState<string | null>(null);
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [pageIndex, setPageIndex] = useState(initialPageIndex);
  const [detail, setDetail] = useState<PageDetail | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<string | null>(initialBlockId);
  const [error, setError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [markingBlank, setMarkingBlank] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const data = await getJson<Overview>(`${ROOT}/files/${fileId}/overview`);
      setOverview(data);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the document.");
    }
  }, [fileId]);

  useEffect(() => {
    let active = true;
    void getJson<Overview>(`${ROOT}/files/${fileId}/overview`).then((data) => {
      if (active) { setOverview(data); setError(""); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load the document.");
    });
    return () => { active = false; };
  }, [fileId]);
  const jobStatus = overview?.job?.status;
  useEffect(() => {
    if (!jobStatus || !["queued", "running"].includes(jobStatus)) return;
    const timer = window.setInterval(() => void loadOverview(), 4000);
    return () => window.clearInterval(timer);
  }, [jobStatus, loadOverview]);

  const extractionId = selectedExtraction ?? overview?.extractions[0]?.id ?? null;
  const progress = overview?.job?.progress_done ?? 0;
  useEffect(() => {
    if (!extractionId) return;
    let active = true;
    void getJson<PageSummary[]>(`${ROOT}/extractions/${extractionId}/pages`).then((items) => {
      if (active) setPages(items);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load pages.");
    });
    return () => { active = false; };
  }, [extractionId, progress]);

  useEffect(() => {
    if (!extractionId) return;
    let active = true;
    void getJson<PageDetail>(`${ROOT}/extractions/${extractionId}/pages/${pageIndex}`).then((item) => {
      if (active) setDetail(item);
    }).catch(() => {
      if (active) setDetail(null);
    });
    return () => { active = false; };
  }, [extractionId, pageIndex, progress]);

  async function retry() {
    if (!overview?.job || !window.confirm("Run a new extraction attempt for this PDF? Earlier results will be kept.")) return;
    setRetrying(true);
    try {
      const response = await fetch(`${ROOT}/jobs/${overview.job.id}/retry`, { method: "POST" });
      if (!response.ok) throw new Error(`Could not requeue extraction (HTTP ${response.status}).`);
      setSelectedExtraction(null);
      setPages([]);
      setDetail(null);
      await loadOverview();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not retry extraction.");
    } finally {
      setRetrying(false);
    }
  }

  async function markBlank() {
    if (!extractionId || !visibleDetail || visibleDetail.normalized_text.trim()) return;
    if (!window.confirm("Have you visually checked the original PDF and confirmed this page has no visible content? This local review does not approve the law.")) return;
    setMarkingBlank(true);
    try {
      const response = await fetch(`${ROOT}/extractions/${extractionId}/pages/${pageIndex}/mark-blank`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Local reviewer compared the original PDF page with the empty saved extraction and found no visible content." }),
      });
      if (!response.ok) throw new Error(`Could not record blank-page review (HTTP ${response.status}).`);
      const [nextPages, nextDetail] = await Promise.all([
        getJson<PageSummary[]>(`${ROOT}/extractions/${extractionId}/pages`),
        getJson<PageDetail>(`${ROOT}/extractions/${extractionId}/pages/${pageIndex}`),
      ]);
      setPages(nextPages); setDetail(nextDetail); setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record blank-page review.");
    } finally {
      setMarkingBlank(false);
    }
  }

  const activeExtraction = overview?.extractions.find((item) => item.id === extractionId);
  const pageSummary = pages.find((page) => page.page_index === pageIndex);
  const visibleDetail = detail?.page_index === pageIndex ? detail : null;
  const activeBlock = visibleDetail?.blocks.find((block) => block.id === selectedBlock);

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[100rem] items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div><p className="text-lg font-bold">LegalMind<span className="text-teal-700">.</span></p><p className="text-xs text-slate-500">Source extraction inspector</p></div>
        <Link href="/admin/ingest" className="text-sm font-semibold text-teal-800 underline">← Uploads</Link>
      </div>
    </header>

    <main className="mx-auto max-w-[100rem] px-5 py-6 sm:px-8">
      {error && <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</p>}
      {!overview && !error && <p role="status">Loading registered PDF…</p>}
      {overview && <>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Phase A · Page extraction</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{overview.title}</h1>
            <p className="mt-2 text-sm text-slate-600">{overview.original_filename} · {overview.page_count} physical pages{overview.edition_key ? ` · ${overview.edition_key}` : ""}</p>
            {overview.source_url && <a href={overview.source_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-teal-800 underline">Open recorded source URL ↗</a>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void loadOverview()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-100">Refresh</button>
            {overview.job && ["completed", "failed"].includes(overview.job.status) && <button type="button" disabled={retrying} onClick={() => void retry()} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">{retrying ? "Requeuing…" : "Run new extraction"}</button>}
          </div>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-4">
          <div className={`rounded-xl border p-4 ${statusTone(overview.job?.status ?? "queued")}`}><p className="text-xs font-semibold uppercase">Job</p><p className="mt-1 text-lg font-bold capitalize">{overview.job?.status ?? "Not queued"}</p><p className="text-xs">{overview.job?.progress_done ?? 0} / {overview.job?.progress_total ?? overview.page_count} pages attempted</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold uppercase text-slate-500">Extracted</p><p className="mt-1 text-2xl font-bold">{activeExtraction?.outcomes.extracted ?? 0}</p></div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-semibold uppercase text-amber-900">Extractor flagged</p><p className="mt-1 text-2xl font-bold text-amber-900">{activeExtraction?.outcomes.needs_review ?? 0}</p><p className="text-xs">{pages.filter((page) => page.review_decision === "mark_blank").length} locally checked as blank</p></div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4"><p className="text-xs font-semibold uppercase text-red-900">Failed</p><p className="mt-1 text-2xl font-bold text-red-900">{activeExtraction?.outcomes.failed ?? 0}</p></div>
        </div>
        {overview.job?.error_message && <p className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">Job error: {overview.job.error_message}</p>}
        <p className="mb-5 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-950">“Completed” means every physical page has a recorded extraction outcome. It does not mean the text is legally verified or searchable. Blank candidates and OCR text require human inspection.</p>

        {overview.extractions.length > 1 && <div className="mb-5"><label htmlFor="extraction" className="mr-2 text-sm font-semibold">Extraction attempt</label><select id="extraction" value={extractionId ?? ""} onChange={(event) => { setSelectedExtraction(event.target.value); setPageIndex(1); setPages([]); setDetail(null); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">{overview.extractions.map((item, index) => <option key={item.id} value={item.id}>Attempt {overview.extractions.length - index} · {item.status} · {new Date(item.created_at).toLocaleString()}</option>)}</select></div>}

        <div className="grid gap-5 xl:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label="PDF pages" className="rounded-xl border border-slate-200 bg-white p-3 xl:self-start">
            <p className="mb-3 px-1 text-sm font-bold">Physical pages</p>
            <div className="grid max-h-[36rem] grid-cols-3 gap-2 overflow-auto sm:grid-cols-6 xl:grid-cols-2">
              {Array.from({ length: overview.page_count }, (_, index) => index + 1).map((number) => {
                const item = pages.find((page) => page.page_index === number);
                return <button key={number} type="button" onClick={() => { setPageIndex(number); setSelectedBlock(null); setDetail(null); }} aria-current={number === pageIndex ? "page" : undefined} className={`rounded-lg border p-2 text-left text-xs ${number === pageIndex ? "border-teal-700 ring-2 ring-teal-200" : "border-slate-200"} ${item ? statusTone(item.review_decision === "mark_blank" ? "verified_blank" : item.outcome) : "bg-slate-50 text-slate-500"}`}><span className="block text-sm font-bold">{number}</span><span className="capitalize">{item?.review_decision === "mark_blank" ? "checked blank" : item?.outcome.replaceAll("_", " ") ?? "pending"}</span></button>;
              })}
            </div>
          </nav>

          <div className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-lg font-bold">Page {pageIndex} of {overview.page_count}</h2><p className="text-xs text-slate-600">{pageSummary ? `${pageSummary.extraction_method} · ${pageSummary.text_length} characters · ${pageSummary.block_count} blocks · ${pageSummary.table_count ?? 0} tables` : "Not processed yet"}</p></div>
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <section aria-label="Original PDF page" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <h3 className="mb-3 text-sm font-bold">Original PDF page</h3>
                <div className="overflow-auto rounded border border-slate-200 bg-slate-100">
                  <div className="relative mx-auto w-fit max-w-full">
                    <img src={`${ROOT}/files/${fileId}/pages/${pageIndex}/preview`} alt={`Original PDF page ${pageIndex}`} className="block max-h-[75vh] max-w-full" />
                    {visibleDetail?.width_pt && visibleDetail.height_pt && visibleDetail.blocks.filter((block) => block.bbox && block.kind !== "figure").map((block) => {
                      const box = block.bbox!;
                      return <button key={block.id} type="button" title={`Block ${block.ordinal}: ${block.kind}`} aria-label={`Highlight block ${block.ordinal}`} onClick={() => setSelectedBlock(block.id)} style={{ left: `${box.x0 / visibleDetail.width_pt! * 100}%`, top: `${box.y0 / visibleDetail.height_pt! * 100}%`, width: `${Math.max((box.x1 - box.x0) / visibleDetail.width_pt! * 100, 1)}%`, height: `${Math.max((box.y1 - box.y0) / visibleDetail.height_pt! * 100, 1)}%` }} className={`absolute border-2 ${selectedBlock === block.id ? "border-orange-600 bg-orange-300/25" : "border-teal-500/50 hover:bg-teal-300/20"}`} />;
                    })}
                  </div>
                </div>
              </section>

              <section aria-label="Extracted page text" className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Extracted text saved in database</h3>{visibleDetail && <span className={`rounded-full border px-2 py-1 text-xs font-semibold capitalize ${statusTone(visibleDetail.review_decision === "mark_blank" ? "verified_blank" : visibleDetail.outcome)}`}>{visibleDetail.review_decision === "mark_blank" ? "visually checked blank" : visibleDetail.outcome.replaceAll("_", " ")}</span>}</div>
                {visibleDetail ? <>
                  <p className="mb-3 break-all text-xs text-slate-600">Method: {visibleDetail.extraction_method} · OCR confidence: {visibleDetail.ocr_confidence ?? "not applicable"} · SHA-256 of normalized text: {visibleDetail.text_sha256 ?? "not recorded"}</p>
                  <div className="mb-3"><WarningList items={visibleDetail.warnings} /></div>
                  {visibleDetail.warnings.some((warning) => warning.code === "blank_candidate") && <div className="mb-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs"><p>{visibleDetail.review_decision === "mark_blank" ? `Blank-page review recorded: ${visibleDetail.review_reason ?? "No reason saved."}` : "Compare the original PDF image above with the empty saved text before marking this page blank."}</p>{visibleDetail.review_decision !== "mark_blank" && <button type="button" disabled={markingBlank} onClick={() => void markBlank()} className="mt-2 rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white disabled:opacity-50">{markingBlank ? "Recording..." : "I checked: this page is blank"}</button>}<p className="mt-1">Local-only review without authenticated identity; the original extractor warning is retained.</p></div>}
                  <details className="mb-3 rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold">Saved raw page text ({visibleDetail.raw_text.length} characters)</summary><pre className="mt-3 max-h-[45vh] overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">{visibleDetail.raw_text || "[empty]"}</pre></details>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">Saved normalized page text ({visibleDetail.normalized_text.length} characters)</h4>
                  {visibleDetail.normalized_text ? <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-sans text-sm leading-6">{visibleDetail.normalized_text}</pre> : <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">No text was captured from this page. Compare the original image and review the warning above.</p>}
                </> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{activeExtraction ? "This page has not been saved yet, or its result is still loading." : "Start the extraction worker to see results here."}</p>}
              </section>
            </div>

            {visibleDetail && visibleDetail.table_regions?.length > 0 && <section className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
              <h3 className="text-sm font-bold text-amber-950">Detected tables saved in database ({visibleDetail.table_regions.length})</h3>
              <p className="mt-1 text-xs text-amber-900">Detected row groups can hold several legal entries. Compare the original PDF with the individual entries below; only rows labeled visually reviewed have a recorded visual check.</p>
              {visibleDetail.table_regions.map((region, regionIndex) => <div key={regionIndex} className="mt-4 overflow-x-auto rounded-lg border border-amber-200 bg-white p-3">
                <p className="mb-2 text-xs font-semibold">Table {regionIndex + 1}: {region.row_count} rows, {region.column_count} columns, {region.status.replaceAll("_", " ")}</p>
                <table className="w-full min-w-[36rem] border-collapse text-left text-xs"><tbody>{region.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, columnIndex) => <td key={columnIndex} className="border border-slate-200 p-2 align-top"><pre className="whitespace-pre-wrap break-words font-sans">{cell.text ?? "[empty or merged cell]"}</pre></td>)}</tr>)}</tbody></table>
                {region.atomic_rows && region.atomic_rows.filter((row) => row.row_type === "entry").length > 0 && <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50 p-3"><h4 className="text-sm font-bold">Individual entries ({region.atomic_rows.filter((row) => row.row_type === "entry").length})</h4><p className="mt-1 text-xs">{region.status === "visually_reviewed_rows" ? `${region.reviewed_by ?? "Source reviewer"}: ${region.review_note ?? "Compared with PDF."}` : "Automatic candidates; not visually reviewed."}</p><table className="mt-2 w-full min-w-[36rem] border-collapse text-left text-xs"><thead><tr>{region.rows[0].map((cell, index) => <th key={index} className="border border-teal-200 bg-white p-2">{cell.text ?? `Column ${index + 1}`}</th>)}</tr></thead><tbody>{region.atomic_rows.filter((row) => row.row_type === "entry").map((row, index) => <tr key={`${row.source_row_index}-${row.item_index}-${index}`}>{row.cells.map((cell, columnIndex) => <td key={columnIndex} className="whitespace-pre-wrap border border-teal-200 bg-white p-2 align-top">{cell ?? ""}</td>)}</tr>)}</tbody></table></div>}
              </div>)}
            </section>}

            {visibleDetail && <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold">Extracted blocks ({visibleDetail.blocks.length})</h3>
              <p className="mt-1 text-xs text-slate-500">Select a text block to highlight its position on the original page. Bounding boxes are extraction aids, not proof of text accuracy.</p>
              {activeBlock && <p className="mt-3 rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs">Selected block {activeBlock.ordinal}: {activeBlock.normalized_text.slice(0, 240)}</p>}
              <div className="mt-3 grid items-start gap-2 md:grid-cols-2">{visibleDetail.blocks.map((block) => <article key={block.id} className={`min-w-0 rounded-lg border p-3 text-xs ${selectedBlock === block.id ? "border-orange-400 bg-orange-50" : "border-slate-200"}`}><button type="button" onClick={() => setSelectedBlock(block.id)} className="text-left font-bold text-teal-800 underline">Block {block.ordinal} · {block.kind} · highlight on PDF</button><p className="mt-2 break-all font-mono text-[11px] text-slate-500">ID {block.id}</p><p className="mt-1 text-slate-600">Page text offsets: {block.page_char_start ?? "none"}–{block.page_char_end ?? "none"} · Box: {block.bbox ? `${block.bbox.x0}, ${block.bbox.y0}, ${block.bbox.x1}, ${block.bbox.y1}` : "none"}</p><p className="mt-2 font-semibold">Saved normalized block text</p><pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words bg-white p-2 font-sans">{block.normalized_text || "[empty]"}</pre><details className="mt-2"><summary className="cursor-pointer font-semibold">Saved raw block text</summary><pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words bg-white p-2 font-sans">{block.raw_text || "[empty]"}</pre></details><WarningList items={block.warnings} /></article>)}</div>
            </section>}
          </div>
        </div>
      </>}
    </main>
  </div>;
}
