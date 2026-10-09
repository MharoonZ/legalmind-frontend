"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import DatabaseAudit from "./database-audit";
import ApprovalPanel from "../../approval-panel";

type Warning = { code: string; message: string; extraction_id?: string | null; page_index?: number | null; block_id?: string | null };
type Provision = { id: string; parent_id: string | null; kind: string; label: string | null; reference_path: string; ordinal: number; heading: string | null; text_length: number; span_count: number };
type Overview = {
  id: string; revision_number: number; legal_version_id: string; title: string; edition_key: string;
  review_state: string; parser_version: string; content_sha256: string | null;
  parser_report: { warnings: Warning[]; coverage: Record<string, number> | null } | null;
  job: { id: string; status: string; progress_done: number; progress_total: number | null; error_message: string | null } | null;
  sources: { file_id: string; extraction_id: string; filename: string; role: string; page_count: number }[];
  provisions: Provision[];
};
type Span = { file_id: string; extraction_id: string; page_index: number; block_id: string; block_ordinal: number; provision_char_start: number; provision_char_end: number; block_char_start: number | null; block_char_end: number | null; mapping_quality: string; source_text: string };
type Detail = { id: string; kind: string; label: string | null; reference_path: string; heading: string | null; own_text: string; spans: Span[]; references: { raw_reference: string; resolution_status: string }[] };
type CoverageRow = { file_id: string; page_index: number; block_id: string; block_ordinal: number; status: string; reason: string; text_preview: string };

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const ROOT = `${API_BASE}/local-admin/legal/revisions`;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Draft inspector request failed (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}

export default function DraftStructureInspector({ revisionId }: { revisionId: string }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [coverageStatus, setCoverageStatus] = useState("unmapped");
  const [coverageRows, setCoverageRows] = useState<CoverageRow[]>([]);
  const [error, setError] = useState("");
  const [retrying, setRetrying] = useState(false);

  const refresh = useCallback(async () => {
    try { setOverview(await getJson<Overview>(`${ROOT}/${revisionId}`)); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load draft."); }
  }, [revisionId]);

  useEffect(() => {
    let active = true;
    void getJson<Overview>(`${ROOT}/${revisionId}`).then((item) => { if (active) setOverview(item); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load draft."); });
    return () => { active = false; };
  }, [revisionId]);
  const jobStatus = overview?.job?.status;
  useEffect(() => {
    if (!jobStatus || !["queued", "running"].includes(jobStatus)) return;
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [jobStatus, refresh]);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    void getJson<Detail>(`${ROOT}/${revisionId}/provisions/${selectedId}`)
      .then((item) => { if (active) setDetail(item); })
      .catch(() => { if (active) setDetail(null); });
    return () => { active = false; };
  }, [revisionId, selectedId]);
  useEffect(() => {
    let active = true;
    void getJson<CoverageRow[]>(`${ROOT}/${revisionId}/coverage?status=${coverageStatus}&limit=100`)
      .then((rows) => { if (active) setCoverageRows(rows); })
      .catch(() => { if (active) setCoverageRows([]); });
    return () => { active = false; };
  }, [revisionId, coverageStatus, jobStatus]);

  async function retry() {
    if (!window.confirm("Retry this failed draft job? No previous parsed content will be overwritten.")) return;
    setRetrying(true);
    try {
      const response = await fetch(`${ROOT}/${revisionId}/retry`, { method: "POST" });
      if (!response.ok) throw new Error(`Could not retry (HTTP ${response.status}).`);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not retry."); }
    finally { setRetrying(false); }
  }

  const warnings = overview?.parser_report?.warnings ?? [];
  const coverage = overview?.parser_report?.coverage;
  const depths = new Map<string, number>();
  for (const node of overview?.provisions ?? []) depths.set(node.id, node.parent_id ? Math.min((depths.get(node.parent_id) ?? 0) + 1, 5) : 0);

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-[100rem] items-center justify-between px-5 py-4 sm:px-8"><div><p className="text-lg font-bold">LegalMind<span className="text-teal-700">.</span></p><p className="text-xs text-slate-500">Legal-structure inspector</p></div><Link href="/admin/ingest" className="text-sm font-semibold text-teal-800 underline">Back to uploads</Link></div></header>
    <main className="mx-auto max-w-[100rem] px-5 py-7 sm:px-8">
      {error && <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</p>}
      {!overview && !error && <p role="status">Loading draft revision...</p>}
      {overview && <>
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Revision {overview.revision_number} / {overview.review_state}</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{overview.title}</h1><p className="mt-2 text-sm text-slate-600">Edition {overview.edition_key} / {overview.sources.length} source PDF{overview.sources.length === 1 ? "" : "s"}</p></div><div className="flex gap-2"><button type="button" onClick={() => void refresh()} className="rounded-lg border bg-white px-3 py-2 text-sm">Refresh</button>{overview.job?.status === "failed" && <button type="button" disabled={retrying} onClick={() => void retry()} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white">Retry job</button>}</div></div>
        <p className={`mt-5 rounded-lg border p-3 text-sm ${overview.review_state === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}>{overview.review_state === "approved" ? "Approved for Phase B indexing. Audit findings and source limitations remain visible below." : "This is an unapproved parser draft. Inspect source warnings and saved legal structure before making an approval decision."}</p>
        <ApprovalPanel key={revisionId} revisionId={revisionId} reviewState={overview.review_state} onApproved={() => void refresh()} />
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Structure job</p><p className="mt-1 text-xl font-bold capitalize">{overview.job?.status ?? "Unknown"}</p><p className="text-xs text-slate-500">{overview.job?.progress_done ?? 0}/{overview.job?.progress_total ?? 0} pages</p></div>
          <div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Provisions</p><p className="mt-1 text-xl font-bold">{coverage?.provisions ?? overview.provisions.length}</p></div>
          <div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Exact spans</p><p className="mt-1 text-xl font-bold">{coverage?.exact_spans ?? 0}</p></div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs text-amber-900">Warnings / partial or unmapped blocks</p><p className="mt-1 text-xl font-bold text-amber-950">{warnings.length} / {(coverage?.partial_blocks ?? 0) + (coverage?.unmapped_blocks ?? 0)}</p></div>
        </div>
        {overview.job?.error_message && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">Job error: {overview.job.error_message}</p>}
        <div className="mt-6 grid gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <section className="min-w-0 rounded-xl border bg-white p-4 xl:self-start"><h2 className="text-base font-bold">Provision tree</h2><p className="mt-1 text-xs text-slate-500">{overview.provisions.length} ordered nodes. Labels are kept as printed.</p><div className="mt-3 max-h-[70vh] space-y-1 overflow-auto">{overview.provisions.map((node) => <button key={node.id} type="button" onClick={() => { setSelectedId(node.id); setDetail(null); }} style={{ paddingLeft: `${12 + (depths.get(node.id) ?? 0) * 16}px` }} className={`block w-full rounded-lg border py-2 pr-2 text-left text-xs ${selectedId === node.id ? "border-teal-600 bg-teal-50" : "border-transparent hover:bg-slate-50"}`}><span className="font-bold capitalize">{node.kind} {node.label}</span><span className="mt-1 block break-words text-slate-600">{node.heading || node.reference_path}</span>{node.text_length > 0 && node.span_count === 0 && <span className="text-red-700">Missing source span</span>}</button>)}</div></section>
          <div className="min-w-0 space-y-5"><section className="rounded-xl border bg-white p-4"><h2 className="text-base font-bold">{detail ? `${detail.kind} ${detail.label ?? ""}` : "Select a provision"}</h2>{detail ? <><p className="mt-1 break-all font-mono text-xs text-slate-500">{detail.reference_path}</p><pre className="mt-4 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 font-sans text-sm leading-6">{detail.own_text}</pre><h3 className="mt-5 text-sm font-bold">Original-page links ({detail.spans.length})</h3><div className="mt-2 space-y-2">{detail.spans.map((span, index) => <div key={`${span.block_id}-${index}`} className="rounded-lg border p-3 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><span>PDF page {span.page_index}, block {span.block_ordinal} / <strong className={span.mapping_quality === "exact" ? "text-emerald-700" : "text-amber-700"}>{span.mapping_quality}</strong></span><Link href={`/admin/ingest/${span.file_id}?page=${span.page_index}&block=${span.block_id}`} className="font-semibold text-teal-800 underline">Compare with original PDF</Link></div><p className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap break-words text-slate-600">{span.source_text}</p></div>)}</div>{detail.references.length > 0 && <p className="mt-4 text-xs text-slate-600">Unresolved textual references: {detail.references.map((item) => item.raw_reference).join("; ")}</p>}</> : <p className="mt-3 text-sm text-slate-500">Inspect a node&apos;s own text and exact provenance spans here.</p>}</section>
            <section className="rounded-xl border bg-white p-4"><h2 className="text-base font-bold">Coverage inspection</h2><p className="mt-1 text-xs text-slate-500">{coverage ? `${coverage.mapped_blocks} mapped / ${coverage.ignored_blocks} intentionally ignored / ${coverage.partial_blocks} partial / ${coverage.unmapped_blocks} unmapped blocks` : "Waiting for parser report"}</p><label htmlFor="coverage-status" className="mt-3 block text-xs font-semibold">Show block classification</label><select id="coverage-status" value={coverageStatus} onChange={(event) => setCoverageStatus(event.target.value)} className="mt-1 rounded-lg border bg-white px-3 py-2 text-sm"><option value="unmapped">Unmapped</option><option value="partial">Partial</option><option value="ignored">Ignored</option><option value="mapped">Mapped</option></select><div className="mt-3 max-h-72 space-y-2 overflow-auto">{coverageRows.length === 0 && <p className="text-xs text-slate-500">No blocks in this category.</p>}{coverageRows.map((row) => <div key={row.block_id} className="rounded-lg border p-3 text-xs"><Link href={`/admin/ingest/${row.file_id}?page=${row.page_index}&block=${row.block_id}`} className="font-semibold text-teal-800 underline">Page {row.page_index}, block {row.block_ordinal}</Link><span className="ml-2 text-slate-600">{row.reason}</span><p className="mt-1 whitespace-pre-wrap break-words text-slate-500">{row.text_preview}</p></div>)}</div>{coverageRows.length === 100 && <p className="mt-2 text-xs text-amber-900">Showing the first 100 blocks. Use the API offset parameter for the rest.</p>}</section>
          </div>
        </div>
        <DatabaseAudit revisionId={revisionId} sources={overview.sources} />
        <section className="mt-5 rounded-xl border bg-white p-4"><h2 className="text-base font-bold">Warnings ({warnings.length})</h2><div className="mt-3 grid max-h-80 gap-2 overflow-auto md:grid-cols-2">{warnings.slice(0, 200).map((item, index) => <div key={`${index}-${item.code}`} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs"><strong>{item.code.replaceAll("_", " ")}</strong>{item.page_index && <span> / page {item.page_index}</span>}<p className="mt-1">{item.message}</p></div>)}</div>{warnings.length > 200 && <p className="mt-2 text-xs">Showing first 200 warnings; the API contains the full report.</p>}</section>
      </>}
    </main>
  </div>;
}
