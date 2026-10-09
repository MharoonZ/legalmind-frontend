/* eslint-disable @next/next/no-img-element -- local-only PDF preview from FastAPI */
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ApprovalPanel from "../../../approval-panel";

type Revision = { id: string; revision_number: number; review_state: string; job_status: string | null };
type Source = { file_id: string; extraction_id: string; filename: string; page_count: number };
type Overview = { id: string; title: string; edition_key: string; review_state: string; sources: Source[] };
type Finding = { code: string; severity: string; message: string };
type Audit = { findings: Finding[]; provision_count: number; coverage_counts: Record<string, number> };
type RelationshipCandidate = { id: string; relation_kind: string; status: string; source_reference_path: string; page_index: number; evidence_text: string; target_title: string; target_reference: string | null; candidate_instrument_id: string | null };
type Relationships = { notice: string; candidates: RelationshipCandidate[] };
type PageSummary = { page_index: number; outcome: string; review_decision: string | null; warnings: { code: string; message: string }[] };
type Span = { provision_id: string; reference_path: string; kind: string; label: string | null; heading: string | null; own_text: string; provision_char_start: number; block_char_start: number | null; block_char_end: number | null };
type NoteLink = { id: string; marker_label: string; marker_text: string; block_char_start: number; block_char_end: number; note_provision_id: string; note_reference_path: string; note_text: string; target_provision_id: string | null; target_reference_path: string | null; target_kind: string | null; target_label: string | null };
type Block = { id: string; ordinal: number; normalized_text: string; coverage_status: string | null; coverage_reason: string | null; spans: Span[]; note_links?: NoteLink[] };
type AtomicTableRow = { source_row_index: number; item_index: number; row_type: string; cells: (string | null)[] };
type TableRegion = { row_count: number; column_count: number; status: string; rows: { text: string | null; bbox: Record<string, number> | null }[][]; atomic_rows?: AtomicTableRow[]; reviewed_by?: string; review_note?: string };
type SavedPage = { file_id: string; extraction_id: string; page_index: number; outcome: string; review_decision: string | null; review_reason: string | null; extraction_method: string; raw_text: string; normalized_text: string; warnings: { code: string; message: string }[]; table_regions: TableRegion[]; blocks: Block[] };
type SavedNode = Span & { pageText: string };
type SavedNote = { id: string; label: string; text: string; links: NoteLink[] };

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const ROOT = `${API_BASE}/local-admin/legal`;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load saved data (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}

function friendlyFinding(finding: Finding): string {
  if (finding.code === "no_operative_structure") return "No operative legal structure found";
  if (finding.code === "too_few_operative_sections") return "Too few operative sections were saved";
  if (finding.code === "contents_mode_into_body") return "Contents parsing may have swallowed the Act";
  if (finding.code === "contents_entries_as_provisions") return "Contents entries were saved as legal provisions";
  if (finding.code === "possible_number_gap") return "Possible missing section number";
  if (finding.code === "possible_duplicate_label") return "Possible duplicate section or rule";
  if (finding.code === "missing_source_span") return "Saved legal text has no source link";
  if (finding.code === "span_text_mismatch") return "Saved legal text differs from its linked extraction";
  if (finding.code === "uncovered_provision_text") return "Some saved legal text lacks an exact source link";
  if (finding.code === "source_blocks_need_review") return "Some extracted text is not fully assigned";
  if (finding.code === "table_cells_need_review") return "Saved table cells need comparison";
  if (finding.code === "source_page_needs_review") return "Source page needs visual review";
  return finding.code.replaceAll("_", " ");
}

function isSourceNote(node: SavedNode): boolean {
  return node.kind === "other" && /^(?:source note\s+\d+|unnumbered source note)$/i.test(node.heading ?? "");
}

function isPageFurniture(node: SavedNode): boolean {
  return node.kind === "other" && node.heading === "Running header";
}

function noteTarget(link: NoteLink): string {
  if (!link.target_provision_id) return "No target provision linked";
  const kind = link.target_kind ?? "provision";
  if (!link.target_label) return kind.charAt(0).toUpperCase() + kind.slice(1);
  const label = kind === "section" || kind === "rule" ? link.target_label : `(${link.target_label})`;
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} ${label}`;
}

function savedHierarchy(path: string): string {
  const names: Record<string, string> = {
    s: "Section", r: "Rule", a: "Article", sub: "Subsection",
    p: "Paragraph", ch: "Chapter", part: "Part", sch: "Schedule",
  };
  return path.split("/").filter((part) => !part.startsWith("f:") && !part.startsWith("duplicate:"))
    .map((part) => {
      const [kind, label] = part.split(":", 2);
      const name = names[kind];
      if (!name || !label) return part;
      return kind === "sub" || kind === "p" ? `${name} (${label})` : `${name} ${label}`;
    }).join(" → ");
}

export default function SimpleReview({ versionId, fileId }: { versionId: string; fileId: string }) {
  const [revisions, setRevisions] = useState<Revision[] | null>(null);
  const [revisionId, setRevisionId] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [relationships, setRelationships] = useState<Relationships | null>(null);
  const [relationshipError, setRelationshipError] = useState("");
  const [summaries, setSummaries] = useState<PageSummary[]>([]);
  const [pageIndex, setPageIndex] = useState(1);
  const [page, setPage] = useState<SavedPage | null>(null);
  const [error, setError] = useState("");
  const [imageReady, setImageReady] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [markingBlank, setMarkingBlank] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const items = await getJson<Revision[]>(`${ROOT}/versions/${versionId}/revisions`);
        const completed = items.filter((item) => item.job_status === "completed");
        let selected = completed[0] ?? items[0];
        if (fileId && completed.length > 1) {
          for (const candidate of completed) {
            const draft = await getJson<Overview>(`${ROOT}/revisions/${candidate.id}`);
            if (draft.sources.some((item) => item.file_id === fileId)) { selected = candidate; break; }
          }
        }
        if (active) { setRevisions(items); setRevisionId(selected?.id ?? ""); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not find a draft for this PDF.");
      }
    })();
    return () => { active = false; };
  }, [versionId, fileId]);

  useEffect(() => {
    if (!revisionId) return;
    let active = true;
    void Promise.all([
      getJson<Overview>(`${ROOT}/revisions/${revisionId}`),
      getJson<Audit>(`${ROOT}/revisions/${revisionId}/audit`),
    ]).then(([savedOverview, savedAudit]) => { if (active) { setOverview(savedOverview); setAudit(savedAudit); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load the draft review."); });
    void getJson<Relationships>(`${ROOT}/revisions/${revisionId}/relationships`)
      .then((items) => { if (active) { setRelationships(items); setRelationshipError(""); } })
      .catch(() => { if (active) setRelationshipError("Cross-law reference proposals could not be loaded. Other saved data is still available below."); });
    return () => { active = false; };
  }, [revisionId]);

  const source = overview?.sources.find((item) => item.file_id === fileId) ?? null;
  useEffect(() => {
    if (!source) return;
    let active = true;
    void getJson<PageSummary[]>(`${ROOT}/extractions/${source.extraction_id}/pages`)
      .then((items) => { if (active) setSummaries(items); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load page status."); });
    return () => { active = false; };
  }, [source]);

  useEffect(() => {
    if (!source) return;
    let active = true;
    void getJson<SavedPage>(`${ROOT}/revisions/${revisionId}/extractions/${source.extraction_id}/pages/${pageIndex}/audit`)
      .then((item) => { if (active) { setPage(item); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load this page."); });
    return () => { active = false; };
  }, [revisionId, source, pageIndex]);

  const visiblePage = page?.extraction_id === source?.extraction_id && page?.page_index === pageIndex ? page : null;
  const savedNodes = useMemo(() => {
    const found = new Map<string, { span: Span; excerpts: string[] }>();
    for (const block of visiblePage?.blocks ?? []) for (const span of block.spans) {
      if (!found.has(span.provision_id)) found.set(span.provision_id, { span, excerpts: [] });
      const excerpt = span.block_char_start !== null && span.block_char_end !== null
        ? block.normalized_text.slice(span.block_char_start, span.block_char_end)
        : block.normalized_text;
      if (excerpt.trim()) found.get(span.provision_id)?.excerpts.push(excerpt);
    }
    return [...found.values()].map(({ span, excerpts }) => ({ ...span, pageText: excerpts.join("\n") }));
  }, [visiblePage]);
  const structureNodes = savedNodes.filter((node) => !isSourceNote(node) && !isPageFurniture(node));
  const pageFurniture = savedNodes.filter(isPageFurniture);
  const savedNotes = useMemo(() => {
    const notes = new Map<string, SavedNote>();
    for (const node of savedNodes) {
      if (isSourceNote(node)) notes.set(node.provision_id, {
        id: node.provision_id, label: node.label ?? "unnumbered", text: node.own_text || node.pageText, links: [],
      });
    }
    for (const block of visiblePage?.blocks ?? []) for (const link of block.note_links ?? []) {
      const note = notes.get(link.note_provision_id) ?? {
        id: link.note_provision_id, label: link.marker_label, text: link.note_text, links: [],
      };
      if (!note.links.some((item) => item.id === link.id)) note.links.push(link);
      notes.set(note.id, note);
    }
    return [...notes.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }, [savedNodes, visiblePage]);
  const unlinkedBlocks = visiblePage?.blocks.filter((block) => block.normalized_text.trim() && block.spans.length === 0 && block.coverage_status !== "ignored") ?? [];
  const currentSummary = summaries.find((item) => item.page_index === pageIndex);
  const isDraftReady = revisions?.some((item) => item.id === revisionId && item.job_status === "completed") ?? false;
  const blockingFindings = audit?.findings.filter((finding) => finding.severity === "error") ?? [];

  async function markCurrentPageBlank() {
    if (!source || !visiblePage || visiblePage.normalized_text.trim()) return;
    if (!window.confirm("Have you compared the original PDF page and confirmed it has no visible content? This records a local, unauthenticated review decision; it does not approve the law.")) return;
    setMarkingBlank(true);
    try {
      const response = await fetch(`${ROOT}/extractions/${source.extraction_id}/pages/${pageIndex}/mark-blank`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Local reviewer compared the original PDF page with the empty saved extraction and found no visible content." }),
      });
      if (!response.ok) throw new Error(`Could not record blank-page review (HTTP ${response.status}).`);
      const [savedPage, pageSummaries, savedAudit] = await Promise.all([
        getJson<SavedPage>(`${ROOT}/revisions/${revisionId}/extractions/${source.extraction_id}/pages/${pageIndex}/audit`),
        getJson<PageSummary[]>(`${ROOT}/extractions/${source.extraction_id}/pages`),
        getJson<Audit>(`${ROOT}/revisions/${revisionId}/audit`),
      ]);
      setPage(savedPage); setSummaries(pageSummaries); setAudit(savedAudit); setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record blank-page review.");
    } finally {
      setMarkingBlank(false);
    }
  }

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8"><p className="text-lg font-bold">LegalMind<span className="text-teal-700">.</span></p><Link href="/admin/ingest" className="text-sm font-semibold text-teal-800 underline">Back to documents</Link></div></header>
    <main className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Simple review</p>
      <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Review saved data</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Check one page at a time. The PDF is the original; the text and sections shown beside it are read back from the database.</p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</p>}
      {revisions === null && !error && <p role="status" className="mt-6 text-sm">Finding saved drafts…</p>}
      {revisions?.length === 0 && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-bold">No legal-section draft yet</h2><p className="mt-1 text-sm">You can inspect saved page extraction now. Build a draft to review which sections were saved.</p><div className="mt-3 flex gap-4">{fileId && <Link href={`/admin/ingest/${fileId}`} className="text-sm font-bold text-teal-800 underline">Inspect saved pages</Link>}<Link href={`/admin/ingest/versions/${versionId}/structure`} className="text-sm font-bold text-teal-800 underline">Build draft structure</Link></div></div>}
      {overview && audit && <>
        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold">{overview.title}</h2><p className="mt-1 text-xs text-slate-600">{source?.filename ?? "Selected PDF"} · edition {overview.edition_key} · revision {revisions?.find((item) => item.id === revisionId)?.revision_number}</p></div><span className={`rounded-full border px-3 py-1 text-xs font-bold ${overview.review_state === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{overview.review_state === "approved" ? "Approved for Phase B" : "Not approved"}</span></div>
          {revisions && revisions.length > 1 && <label className="mt-3 block text-xs font-semibold">Revision<select aria-label="Revision" value={revisionId} onChange={(event) => { setOverview(null); setAudit(null); setRelationships(null); setRelationshipError(""); setPage(null); setSummaries([]); setImageReady(false); setPreviewError(false); setRevisionId(event.target.value); setPageIndex(1); }} className="ml-2 rounded-lg border bg-white px-2 py-2">{revisions.map((item) => <option key={item.id} value={item.id}>Revision {item.revision_number} · {item.review_state} · {item.job_status ?? "no job"}</option>)}</select></label>}
          {!isDraftReady && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">This structure job is not complete. The section review may be incomplete.</p>}
          {!source && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">This PDF is not included in the selected draft. Choose another revision or inspect its saved page extraction.</p>}
        </div>
        <section aria-label="What needs checking" className={`mt-4 rounded-xl border p-3 sm:p-4 ${blockingFindings.length ? "border-red-300 bg-red-50" : "border-amber-200 bg-amber-50"}`}><h2 className="font-bold">What needs checking</h2><p className="mt-1 text-xs text-slate-700">Automated checks cannot certify accuracy; compare the PDF yourself.</p>{blockingFindings.length > 0 && <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-white p-3 text-sm font-bold text-red-900">Structural errors remain. The approval panel records an explicit exception decision; it does not make these errors disappear.</p>}{audit.findings.length === 0 ? <p className="mt-2 text-sm">No automatic issue found. Compare the PDF and saved data page by page.</p> : <ul className="mt-2 grid gap-2 md:grid-cols-2">{audit.findings.map((finding, index) => <li key={`${finding.code}-${index}`} className={`rounded-lg border bg-white p-2 text-xs ${finding.severity === "error" ? "border-red-300" : "border-amber-200"}`}><strong>{friendlyFinding(finding)}</strong><p className="mt-1 text-slate-700">{finding.message}</p></li>)}</ul>}</section>
        <ApprovalPanel key={revisionId} revisionId={revisionId} reviewState={overview.review_state} onApproved={() => {
          void getJson<Overview>(`${ROOT}/revisions/${revisionId}`).then(setOverview);
          void getJson<Revision[]>(`${ROOT}/versions/${versionId}/revisions`).then(setRevisions);
        }} />
        {relationshipError && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">{relationshipError}</p>}
        {relationships && relationships.candidates.length > 0 && <section aria-label="Cross-law references" className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4"><h2 className="font-bold">Cross-law references to verify ({relationships.candidates.length})</h2><p className="mt-1 text-xs text-slate-700">{relationships.notice}</p><div className="mt-3 grid gap-3 md:grid-cols-2">{relationships.candidates.map((item) => <article key={item.id} className="rounded-lg border border-blue-200 bg-white p-3 text-sm"><p className="font-bold capitalize">{item.relation_kind}: {item.target_title}</p><p className="mt-1 text-xs text-slate-600">{item.source_reference_path} · original PDF page {item.page_index}{item.target_reference ? ` · ${item.target_reference}` : ""}</p><p className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">{item.evidence_text}</p><p className="mt-2 text-xs font-semibold text-amber-900">{item.candidate_instrument_id ? "Possible catalogue match; not verified" : "Target law not registered; unresolved"}</p></article>)}</div></section>}
        {source && <>
          <nav aria-label="Choose a PDF page" className="mt-4 rounded-xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Choose a page</h2><p className="text-xs text-slate-600">Page {pageIndex} of {source.page_count} · {currentSummary?.review_decision === "mark_blank" ? "visually checked blank" : currentSummary?.outcome.replaceAll("_", " ") ?? "loading"}</p></div><div className="mt-3 flex max-h-36 flex-wrap gap-2 overflow-auto">{Array.from({ length: source.page_count }, (_, index) => index + 1).map((number) => { const summary = summaries.find((item) => item.page_index === number); return <button type="button" key={number} aria-current={pageIndex === number ? "page" : undefined} onClick={() => { setPageIndex(number); setPage(null); setImageReady(false); setPreviewError(false); }} className={`min-w-10 rounded-lg border px-3 py-2 text-sm font-semibold ${pageIndex === number ? "border-teal-700 bg-teal-800 text-white" : summary?.review_decision === "mark_blank" ? "border-teal-300 bg-teal-50 text-teal-950" : summary?.outcome === "needs_review" || summary?.outcome === "failed" ? "border-amber-300 bg-amber-50 text-amber-950" : "border-slate-200 bg-white hover:bg-slate-100"}`}>{number}</button>; })}</div><p className="mt-2 text-xs text-slate-500">Amber pages need extra attention; every page still needs comparison.</p></nav>
          {visiblePage ? <>
            {visiblePage.warnings.some((warning) => warning.code === "blank_candidate") && <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm">
              {visiblePage.review_decision === "mark_blank" ? <p><strong>Blank page visually checked.</strong> {visiblePage.review_reason} The extractor&apos;s original warning is retained for provenance. This does not approve the legal revision.</p> : <><p><strong>Possible blank page.</strong> Compare the PDF preview with the empty saved text. Only record blank after you have checked the image.</p><button type="button" disabled={markingBlank || !imageReady} onClick={() => void markCurrentPageBlank()} className="mt-2 rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{markingBlank ? "Recording..." : "I checked: this page is blank"}</button><p className="mt-1 text-xs">Local-only, no-login review: the reviewer identity is not authenticated.</p></>}
            </div>}
            {(visiblePage.warnings.some((warning) => warning.code !== "blank_candidate" || visiblePage.review_decision !== "mark_blank") || unlinkedBlocks.length > 0) && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><strong>Check this page:</strong>{visiblePage.warnings.filter((warning) => warning.code !== "blank_candidate" || visiblePage.review_decision !== "mark_blank").map((warning, index) => <p key={`${warning.code}-${index}`} className="mt-1">{warning.message}</p>)}{unlinkedBlocks.length > 0 && <p className="mt-1">{unlinkedBlocks.length} saved text block{unlinkedBlocks.length === 1 ? " has" : "s have"} no linked legal provision.</p>}</div>}
            <div className="mt-4 grid items-start gap-5 lg:grid-cols-2"><section aria-label="Original PDF" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-bold">Original PDF · page {pageIndex}</h2><p className="mt-1 text-xs text-slate-500">Use this as the source of truth.</p><div className="mt-3 overflow-auto rounded border bg-slate-100">{!imageReady && !previewError && <p role="status" className="p-4 text-sm text-slate-600">Loading PDF preview…</p>}{previewError && <p role="alert" className="p-4 text-sm text-red-800">Could not load the original PDF page.</p>}<img key={`${source.file_id}-${pageIndex}`} src={`${ROOT}/files/${source.file_id}/pages/${pageIndex}/preview`} alt={`Original PDF page ${pageIndex}`} onLoad={() => setImageReady(true)} onError={() => setPreviewError(true)} className={`max-h-[75vh] max-w-full ${imageReady ? "block" : "hidden"}`} /></div></section><section aria-label="Saved page text" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-bold">Text saved in database</h2><p className="mt-1 text-xs text-slate-500">{visiblePage.normalized_text.length} characters · {visiblePage.extraction_method} extraction</p><pre className="mt-3 max-h-[75vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-sans text-sm leading-6">{visiblePage.normalized_text || "[No saved text on this page]"}</pre></section></div>
            {visiblePage.table_regions?.length > 0 && <section aria-label="Saved table cells" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
              <h2 className="text-lg font-bold text-amber-950">Table cells saved in database ({visiblePage.table_regions.length})</h2>
              <p className="mt-1 text-sm text-amber-950">Compare each row and cell with the original PDF above. Detected row groups may contain several separate legal entries; use the individual-entry grid only when its status says visually reviewed. The original flat page text remains available above.</p>
              {visiblePage.table_regions.map((region, regionIndex) => <div key={regionIndex} className="mt-4 overflow-x-auto rounded-lg border border-amber-200 bg-white p-3">
                <p className="mb-2 text-xs font-semibold">Table {regionIndex + 1}: {region.row_count} row groups, {region.column_count} columns - {region.status.replaceAll("_", " ")}</p>
                <table className="w-full min-w-[36rem] border-collapse text-left text-xs"><tbody>{region.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, columnIndex) => <td key={columnIndex} className="border border-slate-200 p-2 align-top"><pre className="whitespace-pre-wrap break-words font-sans">{cell.text ?? "[empty or merged cell]"}</pre></td>)}</tr>)}</tbody></table>
                {region.atomic_rows && region.atomic_rows.filter((row) => row.row_type === "entry").length > 0 && <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50 p-3"><h3 className="text-sm font-bold text-teal-950">Individual saved entries ({region.atomic_rows.filter((row) => row.row_type === "entry").length})</h3><p className="mt-1 text-xs text-teal-900">{region.status === "visually_reviewed_rows" ? `${region.reviewed_by ?? "Source reviewer"}: ${region.review_note ?? "Rows compared with PDF."}` : "Automatically split candidates - not visually reviewed."}</p><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[36rem] border-collapse text-left text-xs"><thead><tr>{region.rows[0].map((cell, index) => <th key={index} className="border border-teal-200 bg-white p-2">{cell.text ?? `Column ${index + 1}`}</th>)}</tr></thead><tbody>{region.atomic_rows.filter((row) => row.row_type === "entry").map((row, index) => <tr key={`${row.source_row_index}-${row.item_index}-${index}`}>{row.cells.map((cell, columnIndex) => <td key={columnIndex} className="border border-teal-200 bg-white p-2 align-top whitespace-pre-wrap">{cell ?? ""}</td>)}</tr>)}</tbody></table></div></div>}
              </div>)}
            </section>}
            <section aria-label="Saved legal sections" className="mt-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Legal structure saved from this page</h2>
                  <p className="mt-1 text-xs text-slate-600">Sections, paragraphs, and other document headings are shown here. Source/amendment footnotes are separate below.</p>
                </div>
                <span className="text-sm font-bold text-teal-800">{structureNodes.length} records · {structureNodes.filter((node) => node.kind === "section" || node.kind === "rule").length} sections/rules</span>
              </div>
              {structureNodes.length === 0 ? <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm">No provision is linked to this page. That may be correct for a cover, contents, or blank page; compare the PDF.</p> : <div className="mt-4 grid gap-3 md:grid-cols-2">{structureNodes.map((node) => <article key={node.provision_id} className="min-w-0 rounded-lg border border-slate-200 p-3"><h3 className="text-sm font-bold capitalize">{node.kind} {node.label ?? ""}</h3><p className="mt-1 text-xs text-slate-600">{node.heading || node.reference_path}</p><p className="mt-1 text-xs font-medium text-teal-800">Saved hierarchy: {savedHierarchy(node.reference_path)}</p><p className="mt-3 text-xs font-semibold">Text linked from this page</p><pre className="mt-1 max-h-52 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans text-xs leading-5">{node.pageText || "[No exact text slice]"}</pre><details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold text-teal-800">Show complete saved record (may span pages)</summary><pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans leading-5">{node.own_text || "[Heading only]"}</pre></details></article>)}</div>}
              {unlinkedBlocks.length > 0 && <details className="mt-4 rounded-lg border border-amber-200 p-3"><summary className="cursor-pointer text-sm font-semibold">Show text not linked to a legal section ({unlinkedBlocks.length})</summary>{unlinkedBlocks.map((block) => <pre key={block.id} className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words bg-amber-50 p-2 font-sans text-xs">{block.normalized_text}</pre>)}</details>}
            </section>
            <section aria-label="Saved source notes" className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Source and amendment notes</h2>
                  <p className="mt-1 text-xs text-slate-600">These saved footnotes explain the source or amendment history. They are not part of the operative paragraph text.</p>
                </div>
                <span className="text-sm font-bold text-blue-900">{savedNotes.length} notes</span>
              </div>
              {savedNotes.length === 0 ? <p className="mt-3 text-sm text-slate-600">No separate source-note record is linked to this page.</p> : <div className="mt-4 grid gap-3 md:grid-cols-2">{savedNotes.map((note) => <article key={note.id} className="min-w-0 rounded-lg border border-blue-200 bg-white p-3"><h3 className="text-sm font-bold">{note.label === "unnumbered" ? "Unnumbered source note" : `Source note ${note.label}`}</h3><pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 font-sans text-xs leading-5">{note.text || "[No saved note text]"}</pre>{note.links.length > 0 ? <div className="mt-2 space-y-1 text-xs text-slate-700">{note.links.map((link) => <p key={link.id}>Marker <span className="font-semibold">{link.marker_text || link.marker_label}</span> → {noteTarget(link)}</p>)}</div> : <p className="mt-2 text-xs text-amber-800">No marker link saved on this page.</p>}</article>)}</div>}
            </section>
            {pageFurniture.length > 0 && <details className="mt-4 rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-sm font-semibold">Page headers saved separately ({pageFurniture.length})</summary><p className="mt-2 text-xs text-slate-600">These printed headers are retained for inspection but excluded from operative legal provisions.</p>{pageFurniture.map((node) => <pre key={node.provision_id} className="mt-2 whitespace-pre-wrap break-words rounded bg-slate-50 p-2 font-sans text-xs">{node.pageText}</pre>)}</details>}
            <div className="mt-5 flex flex-wrap gap-4 text-sm"><Link href={`/admin/ingest/${source.file_id}?page=${pageIndex}`} className="font-semibold text-teal-800 underline">See saved extraction blocks</Link><Link href={`/admin/ingest/revisions/${revisionId}`} className="font-semibold text-teal-800 underline">Technical audit (IDs and offsets)</Link></div>
          </> : <p role="status" className="mt-5 rounded-xl border bg-white p-4 text-sm">Loading saved page {pageIndex}…</p>}
        </>}
      </>}
    </main>
  </div>;
}
