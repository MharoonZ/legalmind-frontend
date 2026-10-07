/* eslint-disable @next/next/no-img-element -- local-only PDF preview from FastAPI */
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Source = { file_id: string; extraction_id: string; filename: string; page_count: number };
type Finding = { code: string; severity: string; message: string; provision_id: string | null; reference_path: string | null };
type Audit = { provision_count: number; span_count: number; coverage_counts: Record<string, number>; findings: Finding[] };
type Span = { span_id: string; provision_id: string; reference_path: string; kind: string; label: string | null; heading: string | null; own_text: string; mapping_quality: string; provision_char_start: number; provision_char_end: number; block_char_start: number | null; block_char_end: number | null };
type NoteLink = { id: string; marker_label: string; marker_text: string; block_char_start: number; block_char_end: number; note_provision_id: string; note_reference_path: string; note_text: string; target_provision_id: string | null; target_reference_path: string | null; target_kind: string | null; target_label: string | null };
type Block = { id: string; ordinal: number; kind: string; raw_text: string; normalized_text: string; page_char_start: number | null; page_char_end: number | null; bbox: { x0: number; y0: number; x1: number; y1: number } | null; warnings: { code: string; message: string }[]; coverage_status: string | null; coverage_reason: string | null; spans: Span[]; note_links?: NoteLink[] };
type PageAudit = { file_id: string; extraction_id: string; page_id: string; page_index: number; outcome: string; extraction_method: string; ocr_confidence: number | null; raw_text: string; normalized_text: string; text_sha256: string | null; warnings: { code: string; message: string }[]; blocks: Block[] };

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const ROOT = `${API_BASE}/local-admin/legal`;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Database audit request failed (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}

export default function DatabaseAudit({ revisionId, sources }: { revisionId: string; sources: Source[] }) {
  const [audit, setAudit] = useState<Audit | null>(null);
  const [page, setPage] = useState<PageAudit | null>(null);
  const [selectedExtraction, setSelectedExtraction] = useState(sources[0]?.extraction_id ?? "");
  const [pageIndex, setPageIndex] = useState(1);
  const [error, setError] = useState("");
  const source = sources.find((item) => item.extraction_id === selectedExtraction) ?? sources[0];

  useEffect(() => {
    let active = true;
    void getJson<Audit>(`${ROOT}/revisions/${revisionId}/audit`)
      .then((result) => { if (active) { setAudit(result); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load saved-data checks."); });
    return () => { active = false; };
  }, [revisionId]);

  useEffect(() => {
    if (!source || pageIndex > source.page_count) return;
    let active = true;
    void getJson<PageAudit>(`${ROOT}/revisions/${revisionId}/extractions/${source.extraction_id}/pages/${pageIndex}/audit`)
      .then((result) => { if (active) { setPage(result); setError(""); } })
      .catch((cause: unknown) => { if (active) { setPage(null); setError(cause instanceof Error ? cause.message : "Could not load saved page."); } });
    return () => { active = false; };
  }, [revisionId, source, pageIndex]);

  return <section aria-label="Database audit" className="mt-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <h2 className="text-lg font-bold">Database audit · saved draft versus PDF</h2>
    <p className="mt-1 text-xs leading-5 text-slate-600">This reads persisted page, block, provision, coverage, and span rows. Findings are review prompts, not proof that the legal text is complete or currently applicable.</p>
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {audit && <div className="mt-4">
      <p className="text-sm font-semibold">Saved rows: {audit.provision_count} provisions · {audit.span_count} spans · {audit.coverage_counts.unmapped ?? 0} unmapped blocks · {audit.coverage_counts.partial ?? 0} partial blocks</p>
      <h3 className="mt-4 text-sm font-bold">Read-only integrity findings ({audit.findings.length})</h3>
      {audit.findings.length === 0 ? <p className="mt-2 text-xs text-slate-600">No automated finding. Manual PDF comparison is still required.</p> : <div className="mt-2 max-h-72 space-y-2 overflow-auto">{audit.findings.map((finding, index) => <div key={`${finding.code}-${finding.provision_id ?? index}`} className={`rounded-lg border p-2 text-xs ${finding.severity === "error" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`}><strong>{finding.code.replaceAll("_", " ")}</strong>{finding.reference_path && <span className="ml-2 break-all font-mono">{finding.reference_path}</span>}<p className="mt-1">{finding.message}</p></div>)}</div>}
    </div>}
    {source && <>
      <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4">
        <label className="text-xs font-semibold">Source PDF<select aria-label="Audit source PDF" value={source.extraction_id} onChange={(event) => { setSelectedExtraction(event.target.value); setPageIndex(1); setPage(null); }} className="mt-1 block max-w-64 rounded-lg border bg-white px-2 py-2 font-normal">{sources.map((item) => <option key={item.extraction_id} value={item.extraction_id}>{item.filename}</option>)}</select></label>
        <label className="text-xs font-semibold">Physical page<select aria-label="Audit physical page" value={pageIndex} onChange={(event) => { setPageIndex(Number(event.target.value)); setPage(null); }} className="mt-1 block rounded-lg border bg-white px-2 py-2 font-normal">{Array.from({ length: source.page_count }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label>
        <Link href={`/admin/ingest/${source.file_id}?page=${pageIndex}`} className="pb-2 text-xs font-semibold text-teal-800 underline">Open extraction inspector</Link>
      </div>
      {page && page.extraction_id === source.extraction_id && page.page_index === pageIndex && <>
        <p className="mt-3 break-all text-xs text-slate-600">file_pages ID {page.page_id} · {page.outcome} · {page.extraction_method} · OCR confidence {page.ocr_confidence ?? "n/a"} · text SHA-256 {page.text_sha256 ?? "not recorded"}</p>
        {page.warnings.map((warning, index) => <p key={`${warning.code}-${index}`} className="mt-2 rounded-lg bg-amber-50 p-2 text-xs"><strong>{warning.code}:</strong> {warning.message}</p>)}
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
          <div className="overflow-auto rounded-lg border p-3"><h3 className="mb-2 text-sm font-bold">Original PDF · page {pageIndex}</h3><img src={`${ROOT}/files/${source.file_id}/pages/${pageIndex}/preview`} alt={`Original PDF page ${pageIndex}`} className="max-h-[70vh] max-w-full" /></div>
          <div className="min-w-0 space-y-3"><div className="rounded-lg border p-3"><h3 className="text-sm font-bold">Saved normalized page text ({page.normalized_text.length} characters)</h3><pre className="mt-2 max-h-[45vh] overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans text-xs">{page.normalized_text || "[empty]"}</pre></div><details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-bold">Saved raw page text ({page.raw_text.length} characters)</summary><pre className="mt-2 max-h-[40vh] overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans text-xs">{page.raw_text || "[empty]"}</pre></details></div>
        </div>
        {page.blocks.some((block) => (block.note_links?.length ?? 0) > 0) && <details className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs"><summary className="cursor-pointer font-bold">Saved source-note marker links</summary><div className="mt-2 space-y-2">{page.blocks.flatMap((block) => (block.note_links ?? []).map((link) => <div key={link.id} className="rounded border border-blue-100 bg-white p-2"><p>Block {block.ordinal} · marker {link.marker_text || link.marker_label} · offsets {link.block_char_start}–{link.block_char_end}</p><p className="mt-1 break-all font-mono">note link ID {link.id} · note {link.note_reference_path} ({link.note_provision_id})</p><p className="mt-1 break-all font-mono">target {link.target_reference_path ?? "none"} ({link.target_provision_id ?? "no target"})</p><p className="mt-1 whitespace-pre-wrap break-words">Saved note text: {link.note_text}</p></div>))}</div></details>}
        <h3 className="mt-5 text-sm font-bold">Saved file_blocks and linked provision_spans ({page.blocks.length} blocks)</h3>
        <div className="mt-2 space-y-3">{page.blocks.map((block) => <article key={block.id} className="min-w-0 rounded-lg border border-slate-200 p-3 text-xs"><div className="flex flex-wrap justify-between gap-2"><strong>Block {block.ordinal} · {block.kind} · {block.coverage_status ?? "no coverage row"}</strong><Link href={`/admin/ingest/${source.file_id}?page=${pageIndex}&block=${block.id}`} className="font-semibold text-teal-800 underline">Locate on PDF</Link></div><p className="mt-1 break-all font-mono text-slate-500">file_blocks ID {block.id}</p><p className="mt-1 text-slate-600">Page offsets {block.page_char_start ?? "none"}–{block.page_char_end ?? "none"} · box {block.bbox ? `${block.bbox.x0}, ${block.bbox.y0}, ${block.bbox.x1}, ${block.bbox.y1}` : "none"} · coverage reason {block.coverage_reason ?? "none"}</p><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans">{block.normalized_text || "[empty]"}</pre><details className="mt-2"><summary className="cursor-pointer font-semibold">Raw block text</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans">{block.raw_text || "[empty]"}</pre></details>{block.warnings.map((warning, index) => <p key={`${warning.code}-${index}`} className="mt-1 text-amber-900">{warning.code}: {warning.message}</p>)}<div className="mt-3 border-t pt-2"><strong>Linked saved provision spans ({block.spans.length})</strong>{block.spans.length === 0 && <p className="mt-1 text-slate-600">No provision span points to this block. Check whether this is truly ignorable.</p>}{block.spans.map((span) => <div key={span.span_id} className="mt-2 rounded-lg border border-teal-100 bg-teal-50 p-2"><p className="break-all font-mono">{span.reference_path} · {span.kind} {span.label ?? ""}</p><p className="mt-1 break-all text-slate-600">provisions ID {span.provision_id} · provision_spans ID {span.span_id}</p><p className="mt-1">{span.mapping_quality} · provision offsets {span.provision_char_start}–{span.provision_char_end} · block offsets {span.block_char_start ?? "none"}–{span.block_char_end ?? "none"}</p><p className="mt-1 whitespace-pre-wrap break-words">Mapped block slice: {span.block_char_start !== null && span.block_char_end !== null ? block.normalized_text.slice(span.block_char_start, span.block_char_end) : "[no exact block slice]"}</p><details className="mt-1"><summary className="cursor-pointer font-semibold">Full saved provision own_text</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words bg-white p-2 font-sans">{span.own_text || "[empty]"}</pre></details></div>)}</div></article>)}</div>
      </>}
    </>}
  </section>;
}
