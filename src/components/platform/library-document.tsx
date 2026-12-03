"use client";
/** One library document: its stages, what each produced, and the decisions an administrator makes. */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, date, day, fileSize, relative } from "@/lib/platform";
import {
  JOB_LABEL,
  STAGES,
  STATUS_LABEL,
  TYPE_LABEL,
  count,
  previewUrl,
  stageStates,
  type DocumentDetail,
  type LibraryFile,
  type Taxonomy,
} from "@/lib/library";
import { Icon } from "./icons";
import { DocStatusBadge, isMoving, useLive } from "./library-shared";
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataState,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Form,
  KeyValue,
  Menu,
  PageHeader,
  SearchInput,
  Skeleton,
  Tabs,
  Timeline,
  optional,
  text,
  useAction,
  useDebounced,
  useTab,
  useToast,
  type Tone,
} from "./ui";

const TABS = ["overview", "pages", "structure", "chunks", "history"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: "Overview",
  pages: "Extracted pages",
  structure: "Legal structure",
  chunks: "Chunks & search",
  history: "History",
};
type Act = (action: string, extra?: Record<string, string>, success?: string) => Promise<unknown>;

export function LibraryDocumentPage({ id }: { id: string }) {
  const result = useLive<DocumentDetail>(`/admin/corpus/documents/${id}`, 3500, (data) => !data || isMoving(data.status));
  const taxonomy = useLive<Taxonomy>("/admin/corpus/categories");
  const [tab, setTab] = useTab([...TABS]);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<null | "archive" | "publish" | "unpublish" | "reextract" | "rebuild_structure">(null);
  const { busy, run } = useAction();
  const router = useRouter();
  const act: Act = (action, extra, success) =>
    run(action, async () => {
      await api(`/admin/corpus/documents/${id}/action`, { action, ...extra });
      await result.reload();
    }, success);
  return (
    <DataState result={result}>
      {(d) => {
        const can = (action: string) => d.actions.includes(action);
        return (
          <>
            <PageHeader
              title={d.title}
              breadcrumbs={[{ label: "Administration", href: "/admin" }, { label: "Legal library", href: "/admin/library" }, { label: "Document" }]}
              badge={<DocStatusBadge status={d.status} />}
              subtitle={`${TYPE_LABEL[d.instrument_type] || d.instrument_type} · ${d.jurisdiction_name} · ${d.categories.join(", ") || "Uncategorised"} · ${count(d.page_count, "page")}`}
              actions={
                <>
                  {can("edit") && <Button variant="secondary" icon="pen" onClick={() => setEditing(true)}>Edit details</Button>}
                  <Menu label="More actions" trigger={<span className="lm-button secondary icon"><Icon name="more" size={17} /></span>}>
                    <button className="lm-menu-item" role="menuitem" onClick={() => act("set_mode", { mode: d.mode === "automatic" ? "manual" : "automatic" }, "Processing mode changed")}>
                      Switch to {d.mode === "automatic" ? "manual review" : "automatic processing"}
                    </button>
                    {can("reextract") && <button className="lm-menu-item" role="menuitem" onClick={() => setConfirm("reextract")}>Run extraction again</button>}
                    {can("rebuild_structure") && <button className="lm-menu-item" role="menuitem" onClick={() => setConfirm("rebuild_structure")}>Rebuild legal structure</button>}
                    {can("unpublish") && <button className="lm-menu-item" role="menuitem" onClick={() => setConfirm("unpublish")}>Unpublish</button>}
                    {can("archive") && <button className="lm-menu-item danger" role="menuitem" onClick={() => setConfirm("archive")}>Archive</button>}
                    {can("restore") && <button className="lm-menu-item" role="menuitem" onClick={() => act("restore", undefined, "Document restored")}>Restore</button>}
                  </Menu>
                </>
              }
            />
            <Card>
              <ol className="lib-rail">
                {stageStates(d).map((stage, index) => (
                  <li key={stage.id} data-state={stage.state}>
                    <span className="lib-rail-dot">
                      {stage.state === "done" ? <Icon name="check" size={14} /> : stage.state === "failed" ? <Icon name="x" size={14} /> : index + 1}
                    </span>
                    <strong>{stage.label}</strong>
                  </li>
                ))}
              </ol>
            </Card>
            <div className="lm-stack" style={{ margin: "16px 0" }}>
              <NextStep d={d} act={act} busy={busy} setTab={setTab} publish={() => setConfirm("publish")} edit={() => setEditing(true)} />
            </div>
            <Tabs label="Document sections" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ id: t, label: TAB_LABEL[t] }))} />
            <div className="lm-tab-panel" role="tabpanel" key={tab}>
              {tab === "overview" ? (
                <OverviewTab d={d} />
              ) : tab === "pages" ? (
                <PagesTab d={d} act={act} busy={busy} reload={result.reload} />
              ) : tab === "structure" ? (
                <StructureTab key={d.revision_id} d={d} act={act} busy={busy} reload={result.reload} />
              ) : tab === "chunks" ? (
                <ChunksTab key={`${d.chunk_set_id}:${d.embedded_count}`} d={d} act={act} busy={busy} />
              ) : (
                <HistoryTab d={d} />
              )}
            </div>
            {editing && taxonomy.data && <EditDialog d={d} taxonomy={taxonomy.data} onClose={() => setEditing(false)} reload={result.reload} />}
            <ConfirmDialog
              open={confirm !== null}
              onClose={() => setConfirm(null)}
              danger={confirm === "archive" || confirm === "unpublish"}
              title={
                confirm === "archive" ? "Archive this document?"
                : confirm === "publish" ? "Publish this law?"
                : confirm === "unpublish" ? "Unpublish this law?"
                : confirm === "reextract" ? "Run extraction again?"
                : "Rebuild the legal structure?"
              }
              confirmLabel={confirm === "archive" ? "Archive" : confirm === "publish" ? "Publish" : confirm === "unpublish" ? "Unpublish" : "Start"}
              onConfirm={async () => {
                if (confirm === "publish" || confirm === "unpublish") {
                  await api("/admin/corpus/publications", confirm === "publish" ? { add: [id], remove: [] } : { add: [], remove: [id] });
                  router.push("/admin/library#publish");
                } else {
                  await api(`/admin/corpus/documents/${id}/action`, { action: confirm });
                  await result.reload();
                }
              }}
            >
              {confirm === "archive"
                ? "It is hidden from the library and never published. Nothing is deleted, and you can restore it later."
                : confirm === "publish"
                  ? "A new publication is sealed with every law that is live now plus this one. It is validated against its source first; once live, the AI assistant can answer from it."
                  : confirm === "unpublish"
                    ? "A new publication is sealed without this law. The AI assistant stops answering from it once that publication is live."
                    : confirm === "reextract"
                      ? "Every page is read again, with any saved corrections applied. The structure, chunks and vectors are then rebuilt from the new text. What is published stays live until you publish the new revision."
                      : "The text is parsed again into a new draft revision for you to review. What is published stays live until you publish the new revision."}
            </ConfirmDialog>
          </>
        );
      }}
    </DataState>
  );
}

/* ------------------------------------------------------------- what to do now */
function NextStep({ d, act, busy, setTab, publish, edit }: { d: DocumentDetail; act: Act; busy: string | null; setTab: (t: string) => void; publish: () => void; edit: () => void }) {
  const stage = STAGES.find(([id]) => id === d.stage)?.[1] || d.stage;
  const error = d.stage === "extraction" ? d.ext_error || d.files.find((f) => f.error_message)?.error_message : d.stage === "structure" ? d.structure_error : d.stage === "chunks" ? d.chunk_error : d.embed_error;
  const notes = [];
  if (!d.metadata_confirmed && d.status !== "archived")
    notes.push(
      <Alert key="title" tone="warning" title="Confirm this document's title" action={<span className="lm-row"><Button size="small" variant="secondary" onClick={edit}>Correct title</Button><Button size="small" busy={busy === "confirm_metadata"} onClick={() => act("confirm_metadata", undefined, "Title confirmed")}>Title is correct</Button></span>}>
        The title could not be read from the PDF, so it was taken from the file name. It appears in every citation, so chunking waits until you confirm it.
      </Alert>,
    );
  if (d.update_pending)
    notes.push(<Alert key="live" tone="info">An earlier revision of this law is live. It keeps serving the AI assistant until you publish this one.</Alert>);
  let main = null;
  if (d.status === "failed")
    main = (
      <Alert tone="danger" title={`${stage} failed`} action={<Button size="small" icon="refresh" busy={busy === "retry"} onClick={() => act("retry", undefined, "Queued again")}>Retry</Button>}>
        <span className="lib-error">{error || "The stage stopped without a recorded reason."}</span>
      </Alert>
    );
  else if (isMoving(d.status))
    main = (
      <Alert tone="info" title={`${stage}: ${STATUS_LABEL[d.status].toLowerCase()}`}>
        <span className="lm-row"><span className="lm-spinner" />
          {d.stage === "extraction" && d.ext_total ? `Reading page ${d.ext_done} of ${d.ext_total}.` : d.stage === "embeddings" && d.embed_total ? `${d.embed_done ?? 0} of ${d.embed_total} passages embedded.` : "This page updates by itself."}
        </span>
      </Alert>
    );
  else if (d.stage === "extraction" && d.status === "needs_review")
    main = (
      <Alert tone="warning" title="Review the extracted text" action={<span className="lm-row"><Button size="small" variant="secondary" onClick={() => setTab("pages")}>Open pages</Button><Button size="small" busy={busy === "approve_extraction"} onClick={() => act("approve_extraction", undefined, "Building the legal structure")}>Approve extraction</Button></span>}>
        {d.page_issues ? `${d.page_issues} page${d.page_issues === 1 ? "" : "s"} could not be read with confidence. Compare them with the original, then approve to build the legal structure.` : "Every page was read. Check the text against the original, then approve to build the legal structure."}
      </Alert>
    );
  else if (d.stage === "structure" && d.status === "needs_review")
    main = (
      <Alert tone="warning" title={d.review_state === "rejected" ? "This draft was rejected" : "Review the legal structure"} action={<Button size="small" onClick={() => setTab("structure")}>Open structure</Button>}>
        {d.review_state === "rejected"
          ? "Correct the source pages or rebuild the structure to produce a new draft."
          : d.auto_review?.reasons.length
            ? `Automatic approval stopped: ${d.auto_review.reasons.join(" ")}`
            : `${d.provision_count ?? 0} provisions were identified. Check the sections and audit findings, then approve.`}
      </Alert>
    );
  else if (d.stage === "chunks" && d.status === "needs_review" && d.chunk_set_id)
    main = (
      <Alert tone="warning" title="Review the chunks" action={<span className="lm-row"><Button size="small" variant="secondary" onClick={() => setTab("chunks")}>Open chunks</Button><Button size="small" busy={busy === "approve_chunks"} onClick={() => act("approve_chunks", undefined, "Generating embeddings")}>Approve chunks</Button></span>}>
        {d.chunk_count} searchable passages were built and indexed for keyword search. Approve them to generate embeddings.
      </Alert>
    );
  else if (d.status === "ready")
    main = (
      <Alert tone="success" title="Ready to publish" action={<Button size="small" icon="send" onClick={publish}>Publish</Button>}>
        Every stage completed: {d.chunk_count} passages are chunked, keyword-indexed and embedded. Publishing makes this law available to the AI assistant.
      </Alert>
    );
  else if (d.status === "published")
    main = <Alert tone="success" title="Published">The AI assistant answers from this law. {d.chunk_count} passages are live.</Alert>;
  else if (d.status === "archived") main = <Alert tone="neutral" title="Archived">This document is hidden and will not be published.</Alert>;
  return (
    <>
      {notes}
      {main}
    </>
  );
}

/* ------------------------------------------------------------------ overview */
function OverviewTab({ d }: { d: DocumentDetail }) {
  return (
    <div className="lm-cols-2">
      <Card title="Details">
        <KeyValue
          items={[
            ["Title", d.title],
            ["Type", TYPE_LABEL[d.instrument_type] || d.instrument_type],
            ["Jurisdiction", d.jurisdiction_name],
            ["Categories", d.categories.join(", ") || "—"],
            ["Processing", d.mode === "automatic" ? "Automatic" : "Manual review"],
            ["Citation key", <span className="lm-mono" key="k">{d.citation_key}</span>],
            ["Edition", <span className="lm-mono" key="e">{d.edition_key}</span>],
            ["Published on", d.publication_date && day(d.publication_date)],
            ["In force", (d.effective_from || d.effective_to) && `${day(d.effective_from)} to ${d.effective_to ? day(d.effective_to) : "present"}`],
            ["Added", date(d.created_at)],
          ]}
        />
      </Card>
      <div className="lm-stack">
        <Card title="Source files" flush>
          <div className="lm-list">
            {d.files.map((f) => (
              <div className="lm-list-item" key={f.file_id}>
                <Icon name="file" size={18} />
                <span className="lm-list-main">
                  <span className="lm-list-title">{f.filename}</span>
                  <span className="lm-list-meta">
                    {count(f.page_count, "page")} · {fileSize(f.byte_size)}
                    {f.uploaded_by ? ` · uploaded by ${f.uploaded_by}` : ""}
                    {f.methods ? ` · ${Object.entries(f.methods).map(([k, v]) => `${v} ${k === "native" ? "text" : k}`).join(", ")}` : ""}
                  </span>
                  {f.source_url && <a className="lm-link lm-tiny" href={f.source_url} target="_blank" rel="noreferrer">Official source</a>}
                </span>
                <Badge plain>{f.role}</Badge>
              </div>
            ))}
            {!d.files.length && <EmptyState icon="file" title="No source file" />}
          </div>
        </Card>
        <Card title="Stage results">
          <KeyValue
            items={[
              ["Pages extracted", d.files.some((f) => f.extraction_id) ? `${d.files.reduce((n, f) => n + Object.values(f.outcomes || {}).reduce((a, b) => a + b, 0), 0)} of ${d.page_count}${d.page_issues ? ` · ${d.page_issues} need review` : ""}` : "Not yet"],
              ["Legal structure", d.revision_id ? `Revision ${d.revision_number} · ${d.review_state} · ${d.provision_count ?? 0} provisions` : "Not yet"],
              ["Chunks", d.chunk_set_id ? `${d.chunk_count} passages` : "Not yet"],
              ["Keyword index", d.chunk_set_id ? "Built with the chunks" : "Not yet"],
              ["Embeddings", d.chunk_set_id ? `${d.embedded_count} of ${d.chunk_count} · ${d.embedding_profile.model} (${d.embedding_profile.dimension} dimensions)` : "Not yet"],
              ["Publication", d.status === "published" ? "Live" : d.published ? "An earlier revision is live" : "Not published"],
            ]}
          />
        </Card>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------- pages */
type PageSummary = { page_index: number; outcome: string; extraction_method: string; text_length: number; block_count: number; warnings: { code: string; message: string; severity?: string }[]; table_count: number; review_decision: string | null };
type PageDetail = PageSummary & {
  normalized_text: string;
  ocr_confidence: number | null;
  review_reason: string | null;
  blocks: { id: string; ordinal: number; kind: string; normalized_text: string; warnings: { code: string; message: string }[] }[];
};
const OUTCOME: Record<string, [string, Tone]> = {
  extracted: ["Read", "success"],
  verified_blank: ["Blank", "neutral"],
  needs_review: ["Needs review", "warning"],
  failed: ["Failed", "danger"],
  excluded_with_reason: ["Excluded", "neutral"],
};
const resolved = (p: PageSummary) => p.outcome === "needs_review" && p.review_decision === "mark_blank";

function PagesTab({ d, act, busy, reload }: { d: DocumentDetail; act: Act; busy: string | null; reload: () => Promise<void> }) {
  const [fileId, setFileId] = useState(d.files[0]?.file_id || "");
  const file = d.files.find((f) => f.file_id === fileId) || d.files[0];
  if (!file) return <EmptyState icon="file" title="No source file" />;
  return (
    <div className="lm-stack">
      {d.files.length > 1 && (
        <select className="lm-input" aria-label="Source file" value={file.file_id} onChange={(event) => setFileId(event.target.value)} style={{ maxWidth: 420 }}>
          {d.files.map((f) => (
            <option key={f.file_id} value={f.file_id}>{f.filename}</option>
          ))}
        </select>
      )}
      {file.pending_corrections && Object.keys(file.pending_corrections).length > 0 && (
        <Alert
          tone="info"
          title={`Corrections saved for ${Object.keys(file.pending_corrections).length} page${Object.keys(file.pending_corrections).length === 1 ? "" : "s"}`}
          action={
            <span className="lm-row">
              <DiscardButton file={file} reload={reload} />
              <Button size="small" icon="refresh" busy={busy === "reextract"} disabled={!d.actions.includes("reextract")} onClick={() => act("reextract", undefined, "Extraction queued")}>Apply and re-run extraction</Button>
            </span>
          }
        >
          They take effect when the extraction runs again. The original text is kept.
        </Alert>
      )}
      {file.extraction_id ? (
        <PageBrowser key={file.extraction_id} file={file} reload={reload} />
      ) : (
        <EmptyState icon="clock" title={file.job_status === "failed" ? "Extraction failed" : "This file has not been extracted yet"}>
          {file.job_status === "failed" ? file.error_message : file.progress_total ? `Page ${file.progress_done} of ${file.progress_total}` : "It is waiting in the queue."}
        </EmptyState>
      )}
    </div>
  );
}

function DiscardButton({ file, reload }: { file: LibraryFile; reload: () => Promise<void> }) {
  const { busy, run } = useAction();
  return (
    <Button size="small" variant="ghost" busy={busy === "discard"} onClick={() => run("discard", async () => { await api(`/admin/corpus/files/${file.file_id}/corrections/discard`, {}); await reload(); }, "Corrections discarded")}>
      Discard
    </Button>
  );
}

function PageBrowser({ file, reload }: { file: LibraryFile; reload: () => Promise<void> }) {
  const list = useLive<PageSummary[]>(`/admin/corpus/extractions/${file.extraction_id}/pages`);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [chosen, setPage] = useState<number | null>(null);
  const pages = useMemo(() => (list.data || []).filter((p) => !onlyIssues || (p.outcome !== "extracted" && p.outcome !== "verified_blank" && !resolved(p))), [list.data, onlyIssues]);
  const issues = (list.data || []).filter((p) => p.outcome !== "extracted" && p.outcome !== "verified_blank" && !resolved(p)).length;
  // Open on the first page that needs a decision, until the administrator picks one.
  const page = chosen ?? (list.data || []).find((p) => p.outcome !== "extracted" && p.outcome !== "verified_blank" && !resolved(p))?.page_index ?? 1;
  return (
    <DataState result={list}>
      {() => (
        <div className="lib-pages">
          <div className="lm-stack tight">
            <label className="lm-check lm-small">
              <input type="checkbox" checked={onlyIssues} onChange={() => setOnlyIssues(!onlyIssues)} />
              Only pages to review ({issues})
            </label>
            <div className="lib-page-list" role="listbox" aria-label="Pages">
              {pages.map((p) => {
                const [label, tone] = resolved(p) ? (["Marked blank", "neutral"] as [string, Tone]) : OUTCOME[p.outcome] || [p.outcome, "neutral"];
                return (
                  <button key={p.page_index} role="option" aria-selected={p.page_index === page} aria-current={p.page_index === page} onClick={() => setPage(p.page_index)}>
                    <span>Page {p.page_index}</span>
                    <Badge tone={tone} plain>{label}</Badge>
                  </button>
                );
              })}
              {!pages.length && <span className="lm-small lm-subtle" style={{ padding: 12 }}>No pages need review.</span>}
            </div>
          </div>
          <PageView key={page} file={file} page={page} last={file.page_count} go={setPage} onChanged={async () => { await list.reload(); await reload(); }} />
        </div>
      )}
    </DataState>
  );
}

function PageView({ file, page, last, go, onChanged }: { file: LibraryFile; page: number; last: number; go: (p: number) => void; onChanged: () => Promise<void> }) {
  const base = `/admin/corpus/extractions/${file.extraction_id}/pages/${page}`;
  const result = useLive<PageDetail>(base);
  const [blank, setBlank] = useState(false);
  const [fix, setFix] = useState<PageDetail["blocks"][number] | null>(null);
  const { busy, run } = useAction();
  const toast = useToast();
  return (
    <DataState result={result}>
      {(p) => {
        const [label, tone] = OUTCOME[p.outcome] || [p.outcome, "neutral" as Tone];
        const canBlank = p.outcome === "needs_review" && !p.normalized_text.trim() && p.review_decision !== "mark_blank" && p.warnings.some((w) => w.code === "blank_candidate");
        return (
          <div className="lm-stack">
            <div className="lm-row between">
              <span className="lm-row">
                <Button variant="secondary" size="small" icon="chevronLeft" label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)} />
                <span className="lm-strong">Page {page} of {last}</span>
                <Button variant="secondary" size="small" icon="chevronRight" label="Next page" disabled={page >= last} onClick={() => go(page + 1)} />
                <Badge tone={tone}>{p.review_decision === "mark_blank" ? "Marked blank" : label}</Badge>
                <span className="lm-tiny lm-subtle">
                  {p.extraction_method === "ocr" ? "Read with OCR" : p.extraction_method === "mixed" ? "Text and OCR" : p.extraction_method === "native" ? "Text layer" : "No text"}
                  {p.ocr_confidence !== null ? ` · confidence ${Math.round(p.ocr_confidence * 100)}%` : ""}
                  {p.table_count ? ` · ${p.table_count} table${p.table_count === 1 ? "" : "s"}` : ""}
                </span>
              </span>
              {canBlank && <Button size="small" variant="secondary" onClick={() => setBlank(true)}>Mark as blank page</Button>}
            </div>
            {p.warnings.filter((w) => w.severity !== "info").map((w, index) => (
              <Alert key={index} tone="warning">{w.message}</Alert>
            ))}
            {p.review_reason && <Alert tone="neutral">Reviewer note: {p.review_reason}</Alert>}
            <div className="lib-compare">
              <div className="lm-stack tight">
                <span className="lm-small lm-strong">Original page</span>
                <div className="lib-scan">
                  {/* eslint-disable-next-line @next/next/no-img-element -- an authenticated, per-page render */}
                  <img src={previewUrl(file.file_id, page)} alt={`Original scan of page ${page}`} loading="lazy" />
                </div>
              </div>
              <div className="lm-stack tight">
                <span className="lm-small lm-strong">Extracted text ({p.blocks.length} blocks)</span>
                {p.blocks.map((b) => (
                  <div className="lib-block" key={b.id} data-kind={b.kind} data-warn={b.warnings.some((w) => w.code !== "visually_corrected_glyph")}>
                    <div className="lib-block-head">
                      <span>Block {b.ordinal} · {b.kind}{b.warnings.length ? ` · ${b.warnings.map((w) => w.code.replaceAll("_", " ")).join(", ")}` : ""}</span>
                      {b.kind === "paragraph" && (
                        <span className="lm-row" style={{ gap: 8 }}>
                          {p.warnings.some((w) => w.code === "ambiguous_numbering_glyph") && (
                            <button className="lm-link" disabled={busy !== null} onClick={() => run("glyph" + b.id, async () => { await api(base + "/review", { decision: "confirm_glyph", block_ordinal: b.ordinal }); await onChanged(); toast.success("Saved. Re-run extraction to apply."); })}>
                              Printed as shown
                            </button>
                          )}
                          <button className="lm-link" onClick={() => setFix(b)}>Correct characters</button>
                        </span>
                      )}
                    </div>
                    {b.normalized_text}
                  </div>
                ))}
                {!p.blocks.length && <EmptyState icon="file" title="No text was found on this page" />}
              </div>
            </div>
            <ConfirmDialog
              open={blank}
              onClose={() => setBlank(false)}
              title={`Mark page ${page} as blank?`}
              confirmLabel="Mark blank"
              reason={{ label: "What you saw on the original page", required: true, minLength: 5, placeholder: "Blank reverse side of the title page" }}
              onConfirm={async (reason) => {
                await api(base + "/review", { decision: "mark_blank", reason });
                await result.reload();
                await onChanged();
              }}
            >
              Use this only when the original page carries no legal text. The decision is recorded with your name.
            </ConfirmDialog>
            <Dialog open={fix !== null} onClose={() => setFix(null)} title={`Correct characters in block ${fix?.ordinal}`} description="For characters the PDF's text layer got wrong, such as a letter l printed as the digit 1. The replacement must be the same length, so every citation still points at the right place.">
              {fix && (
                <Form
                  submit="Save correction"
                  onCancel={() => setFix(null)}
                  onSubmit={async (form) => {
                    await api(base + "/review", { decision: "correct", block_ordinal: fix.ordinal, original: text(form, "original"), replacement: text(form, "replacement") });
                    setFix(null);
                    await onChanged();
                    toast.success("Correction saved. Re-run extraction to apply it.");
                  }}
                >
                  <div className="lib-block">{fix.normalized_text}</div>
                  <Field label="Text as extracted" name="original" maxLength={500} placeholder="(l) This Act" hint="Copy the exact wording from the block above. It must appear there exactly once." />
                  <Field label="Text as printed" name="replacement" maxLength={500} placeholder="(1) This Act" />
                </Form>
              )}
            </Dialog>
          </div>
        );
      }}
    </DataState>
  );
}

/* ----------------------------------------------------------------- structure */
type Finding = { code: string; severity: string; message: string; reference_path: string | null };
type Revision = {
  id: string;
  revision_number: number;
  review_state: string;
  content_sha256: string | null;
  job: { status: string; error_message: string | null } | null;
  provisions: { id: string; parent_id: string | null; kind: string; label: string | null; heading: string | null; source_status: string | null; text_length: number }[];
};
type Check = { hard_blockers: string[]; can_approve: boolean; findings: Finding[]; error_count: number; warning_count: number; page_review: { filename: string; page_index: number; outcome: string }[]; content_sha256: string | null };
type Provision = { kind: string; label: string | null; heading: string | null; own_text: string; source_status: string | null; spans: { page_index: number; mapping_quality: string }[] };

function StructureTab({ d, act, busy, reload }: { d: DocumentDetail; act: Act; busy: string | null; reload: () => Promise<void> }) {
  const [revisionId, setRevisionId] = useState(d.revision_id || "");
  const result = useLive<Revision>(revisionId ? `/admin/corpus/revisions/${revisionId}` : null);
  // The audit is the slower read, so the provisions appear without waiting for it.
  const audit = useLive<Check>(revisionId ? `/admin/corpus/revisions/${revisionId}/check` : null);
  const [open, setOpen] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<"approve" | "reject" | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  if (!revisionId)
    return (
      <EmptyState icon="scroll" title="The legal structure has not been built yet">
        It is built from the extracted text once the extraction is approved.
      </EmptyState>
    );
  return (
    <DataState result={result}>
      {(r) => {
        const depth = new Map<string, number>();
        for (const p of r.provisions) depth.set(p.id, p.parent_id ? (depth.get(p.parent_id) ?? 0) + 1 : 0);
        const latest = r.id === d.revision_id;
        const draft = r.review_state === "draft" && r.job?.status === "completed";
        const check = audit.data;
        const issues = check ? check.findings.length + check.page_review.length : 0;
        return (
          <div className="lm-stack">
            <div className="lm-row between">
              <span className="lm-row">
                {d.revisions.length > 1 ? (
                  <select className="lm-input" aria-label="Revision" value={revisionId} onChange={(event) => setRevisionId(event.target.value)} style={{ width: "auto" }}>
                    {d.revisions.map((rev) => (
                      <option key={rev.id} value={rev.id}>Revision {rev.revision_number} · {rev.review_state}</option>
                    ))}
                  </select>
                ) : (
                  <span className="lm-strong">Revision {r.revision_number}</span>
                )}
                <Badge tone={r.review_state === "approved" ? "success" : r.review_state === "rejected" ? "danger" : "warning"}>{r.review_state}</Badge>
                <span className="lm-small lm-subtle">{r.provisions.length} provisions · {check ? `${check.error_count} errors · ${check.warning_count} warnings` : audit.error ? "audit not loaded" : "running the audit…"}</span>
              </span>
              {latest && draft && d.actions.includes("approve_structure") && (
                <span className="lm-row">
                  <Button variant="danger" size="small" onClick={() => setDeciding("reject")}>Reject</Button>
                  <Button size="small" icon="check" disabled={!check?.can_approve} onClick={() => { setAcknowledged(false); setDeciding("approve"); }}>Approve structure</Button>
                </span>
              )}
              {latest && d.actions.includes("rebuild_structure") && r.review_state !== "draft" && (
                <Button variant="secondary" size="small" icon="refresh" busy={busy === "rebuild_structure"} onClick={() => act("rebuild_structure", undefined, "Building a new draft")}>Rebuild structure</Button>
              )}
            </div>
            {r.job?.status === "failed" && <Alert tone="danger" title="Parsing failed"><span className="lib-error">{r.job.error_message}</span></Alert>}
            {check && check.hard_blockers.length > 0 && r.review_state === "draft" && (
              <Alert tone="danger" title="This draft cannot be approved yet">
                {check.hard_blockers.join(" ")} Corrections are made on the source pages; then rebuild the structure.
              </Alert>
            )}
            <div className="lm-cols-2">
              <Card title={`Provisions (${r.provisions.length})`} flush>
                <div className="lib-tree">
                  {r.provisions.map((p) => (
                    <button key={p.id} aria-current={open === p.id} onClick={() => setOpen(p.id)} style={{ paddingLeft: 12 + (depth.get(p.id) || 0) * 16 }}>
                      <span className="kind">{p.kind}</span>
                      <span>
                        {p.label && <span className="lm-strong">{p.label} </span>}
                        {p.heading || (p.text_length ? <span className="lm-subtle">{p.text_length} characters</span> : "")}
                        {p.source_status && <Badge plain> {p.source_status}</Badge>}
                      </span>
                    </button>
                  ))}
                  {!r.provisions.length && <EmptyState icon="scroll" title="No provisions yet" />}
                </div>
              </Card>
              <div className="lm-stack">
                {open && <ProvisionCard revisionId={r.id} provisionId={open} />}
                <Card title={check ? `Audit findings (${issues})` : "Audit findings"} flush>
                  {!check ? (
                    audit.error ? (
                      <ErrorState message={audit.error} onRetry={audit.reload} />
                    ) : (
                      <div style={{ padding: 16 }} role="status" aria-label="Running the audit">
                        <Skeleton rows={3} />
                      </div>
                    )
                  ) : issues ? (
                    <div>
                      {check.page_review.map((p) => (
                        <div className="lib-finding" key={p.filename + p.page_index}>
                          <Badge tone="warning">Page</Badge>
                          <span>{p.filename} page {p.page_index}: {p.outcome.replaceAll("_", " ")}</span>
                        </div>
                      ))}
                      {check.findings.map((f, index) => (
                        <div className="lib-finding" key={index}>
                          <Badge tone={f.severity === "error" ? "danger" : "warning"}>{f.severity === "error" ? "Error" : "Warning"}</Badge>
                          <span>{f.message}<span className="lm-tiny lm-subtle"> · {f.code.replaceAll("_", " ")}</span></span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon="checkCircle" title="The audit found nothing to review">Every provision maps exactly to its source text.</EmptyState>
                  )}
                </Card>
              </div>
            </div>
            <Dialog open={deciding === "approve"} onClose={() => setDeciding(null)} title="Approve this legal structure" description="Approval records that the text was checked against the source. Chunks are built from exactly this revision.">
              <Form
                submit="Approve"
                onCancel={() => setDeciding(null)}
                onSubmit={async (form) => {
                  await api(`/admin/corpus/revisions/${r.id}/approve`, { expected_content_sha256: check?.content_sha256, reason: text(form, "reason"), acknowledge_findings: acknowledged });
                  setDeciding(null);
                  await Promise.all([result.reload(), audit.reload(), reload()]);
                }}
              >
                {issues > 0 && (
                  <label className="lm-check">
                    <input type="checkbox" checked={acknowledged} onChange={() => setAcknowledged(!acknowledged)} required />
                    I have reviewed the {issues} audit finding{issues === 1 ? "" : "s"} listed and accept this text as it is.
                  </label>
                )}
                <Field label="Review note" name="reason" rows={3} minLength={10} maxLength={2000} placeholder="Compared every section with the official PDF." />
              </Form>
            </Dialog>
            <ConfirmDialog
              open={deciding === "reject"}
              onClose={() => setDeciding(null)}
              title="Reject this draft?"
              danger
              confirmLabel="Reject draft"
              reason={{ label: "What is wrong with it", required: true, minLength: 10 }}
              onConfirm={async (reason) => {
                await api(`/admin/corpus/revisions/${r.id}/reject`, { reason });
                await Promise.all([result.reload(), audit.reload(), reload()]);
              }}
            >
              The draft is kept for the record but never chunked. Correct the source pages, then rebuild the structure.
            </ConfirmDialog>
          </div>
        );
      }}
    </DataState>
  );
}

function ProvisionCard({ revisionId, provisionId }: { revisionId: string; provisionId: string }) {
  const result = useLive<Provision>(`/admin/corpus/revisions/${revisionId}/provisions/${provisionId}`);
  return (
    <Card title="Provision text">
      <DataState result={result}>
        {(p) => (
          <div className="lm-stack tight">
            <span className="lm-strong">{[p.kind, p.label].filter(Boolean).join(" ")}{p.heading ? ` · ${p.heading}` : ""}</span>
            <div className="lib-block">{p.own_text || "This provision has no text of its own; see its sub-provisions."}</div>
            <span className="lm-tiny lm-subtle">
              Source: {p.spans.length ? "page " + [...new Set(p.spans.map((s) => s.page_index))].sort((a, b) => a - b).join(", ") : "none"}
              {p.spans.length ? ` · ${p.spans.every((s) => s.mapping_quality === "exact") ? "exact match with the PDF text" : "approximate match"}` : ""}
            </span>
          </div>
        )}
      </DataState>
    </Card>
  );
}

/* -------------------------------------------------------------------- chunks */
type Chunks = {
  chunk_set_id: string | null;
  total: number;
  keyword_indexed: number;
  embedded: number;
  report?: Record<string, number | string>;
  chunks: { id: string; ordinal: number; kind: string; label: string | null; heading: string | null; sequence_in_root: number; root_total_chunks: number; text: string; char_count: number; embedded_at: string | null; pages: number[] }[];
};
const CHUNK_PAGE = 25;

function ChunksTab({ d, act, busy }: { d: DocumentDetail; act: Act; busy: string | null }) {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const query = useDebounced(search);
  const path = `/admin/corpus/documents/${d.id}/chunks?limit=${CHUNK_PAGE}&offset=${offset}` + (query.trim() ? "&q=" + encodeURIComponent(query.trim()) : "");
  const result = useLive<Chunks>(path);
  return (
    <DataState result={result}>
      {(c) =>
        !c.chunk_set_id ? (
          <EmptyState icon="scroll" title="No chunks yet">Chunks are generated automatically once the legal structure is approved.</EmptyState>
        ) : (
          <div className="lm-stack">
            <div className="lm-stats">
              <StatBox label="Chunks" value={d.chunk_count ?? c.total} hint="One per section where possible" />
              <StatBox label="Keyword index" value={`${c.keyword_indexed} / ${d.chunk_count ?? c.total}`} hint="Indexed as each chunk is saved" ok={c.keyword_indexed === (d.chunk_count ?? c.total)} />
              <StatBox label="Embeddings" value={`${c.embedded} / ${d.chunk_count ?? c.total}`} hint={d.embedding_profile.model} ok={c.embedded === (d.chunk_count ?? c.total)} />
            </div>
            <div className="lm-row between">
              <SearchInput value={search} onChange={(value) => { setSearch(value); setOffset(0); }} placeholder="Test the keyword index, e.g. punishment imprisonment" />
              <span className="lm-row">
                {d.actions.includes("rebuild_chunks") && <Button size="small" variant="secondary" icon="refresh" busy={busy === "rebuild_chunks"} onClick={() => act("rebuild_chunks", undefined, "Rebuilding chunks")}>Regenerate chunks</Button>}
                {d.actions.includes("rebuild_embeddings") && <Button size="small" variant="secondary" icon="refresh" busy={busy === "rebuild_embeddings"} onClick={() => act("rebuild_embeddings", undefined, "Regenerating embeddings")}>Regenerate embeddings</Button>}
                {d.actions.includes("approve_chunks") && <Button size="small" icon="check" busy={busy === "approve_chunks"} onClick={() => act("approve_chunks", undefined, "Generating embeddings")}>Approve chunks</Button>}
              </span>
            </div>
            {query.trim() && <span className="lm-small lm-subtle">{c.total} chunk{c.total === 1 ? "" : "s"} match “{query.trim()}” in the keyword index.</span>}
            <div className="lm-stack tight">
              {c.chunks.map((chunk) => (
                <details className="lib-chunk" key={chunk.id}>
                  <summary>
                    <span className="lm-tiny lm-subtle">#{chunk.ordinal}</span>
                    <span className="lm-strong lm-truncate">{[chunk.kind, chunk.label].filter(Boolean).join(" ")}{chunk.heading ? ` · ${chunk.heading}` : ""}</span>
                    {chunk.root_total_chunks > 1 && <Badge plain>part {chunk.sequence_in_root} of {chunk.root_total_chunks}</Badge>}
                    <span className="lm-tiny lm-subtle">{chunk.char_count.toLocaleString()} characters · page {chunk.pages.join(", ") || "?"}</span>
                    <Badge tone={chunk.embedded_at ? "success" : "neutral"} plain>{chunk.embedded_at ? "Embedded" : "Not embedded"}</Badge>
                  </summary>
                  <pre>{chunk.text}</pre>
                </details>
              ))}
              {!c.chunks.length && <EmptyState icon="search" title="No chunks match this search" />}
            </div>
            {c.total > CHUNK_PAGE && (
              <div className="lm-row between">
                <span className="lm-small lm-subtle">{offset + 1}–{Math.min(offset + CHUNK_PAGE, c.total)} of {c.total}</span>
                <span className="lm-row">
                  <Button variant="secondary" size="small" icon="chevronLeft" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - CHUNK_PAGE))}>Previous</Button>
                  <Button variant="secondary" size="small" iconRight="chevronRight" disabled={offset + CHUNK_PAGE >= c.total} onClick={() => setOffset(offset + CHUNK_PAGE)}>Next</Button>
                </span>
              </div>
            )}
          </div>
        )
      }
    </DataState>
  );
}

function StatBox({ label, value, hint, ok }: { label: string; value: React.ReactNode; hint: string; ok?: boolean }) {
  return (
    <div className="lm-stat">
      <span className="lm-tiny lm-subtle">{label}</span>
      <span className="lm-row" style={{ gap: 6 }}>
        <span className="lm-num" style={{ fontSize: 20, fontWeight: 600 }}>{value}</span>
        {ok && <Icon name="checkCircle" size={16} />}
      </span>
      <span className="lm-tiny lm-subtle">{hint}</span>
    </div>
  );
}

/* ------------------------------------------------------------------- history */
const ADMIN_ACTION: Record<string, string> = {
  corpus_uploaded: "Uploaded",
  corpus_metadata_updated: "Details edited",
  corpus_approve_extraction: "Extraction approved",
  corpus_rebuild_structure: "Structure rebuild requested",
  corpus_reextract: "Extraction re-run requested",
  corpus_approve_chunks: "Chunks approved",
  corpus_rebuild_chunks: "Chunks regenerated",
  corpus_rebuild_embeddings: "Embeddings regenerated",
  corpus_retry: "Retry requested",
  corpus_confirm_metadata: "Title confirmed",
  corpus_set_mode: "Processing mode changed",
  corpus_archive: "Archived",
  corpus_restore: "Restored",
  corpus_publish: "Publication requested",
  corpus_unpublish: "Removal from publication requested",
};

function HistoryTab({ d }: { d: DocumentDetail }) {
  if (!d.history.length) return <EmptyState icon="clock" title="No history yet" />;
  return (
    <Card>
      <Timeline
        items={d.history.map((event, index) => {
          const failed = event.status === "failed" || event.status === "reject";
          const title =
            event.kind === "job"
              ? `${JOB_LABEL[event.stage] || event.stage} ${event.status === "running" ? "started" : event.status}${event.attempt && event.attempt > 1 ? ` (attempt ${event.attempt})` : ""}`
              : event.kind === "review"
                ? `${event.stage === "structure" ? "Legal structure" : "Page"} ${event.status === "approve" ? "approved" : event.status === "reject" ? "rejected" : event.status.replaceAll("_", " ")}`
                : ADMIN_ACTION[event.status] || event.status.replace("corpus_", "").replaceAll("_", " ");
          return {
            id: String(index),
            title,
            body: event.detail || undefined,
            meta: `${date(event.at)} (${relative(event.at)})${event.actor ? ` · ${event.actor}` : ""}`,
            tone: failed ? "danger" : event.status === "completed" || event.status === "approve" ? "success" : "neutral",
            icon: failed ? "x" : event.kind === "admin" ? "user" : event.status === "running" ? "clock" : "check",
          };
        })}
      />
    </Card>
  );
}

/* ---------------------------------------------------------------------- edit */
function EditDialog({ d, taxonomy, onClose, reload }: { d: DocumentDetail; taxonomy: Taxonomy; onClose: () => void; reload: () => Promise<void> }) {
  const [chosen, setChosen] = useState<string[]>(d.category_ids);
  const toast = useToast();
  const locked = d.published;
  return (
    <Dialog open wide onClose={onClose} title="Edit document details">
      <Form
        submit="Save details"
        onCancel={onClose}
        onSubmit={async (form) => {
          const title = text(form, "title");
          await api(`/admin/corpus/documents/${d.id}/metadata`, {
            ...(title !== d.title ? { title } : {}),
            instrument_type: text(form, "instrument_type"),
            category_ids: chosen,
            mode: text(form, "mode"),
            publication_date: optional(form, "publication_date"),
            effective_from: optional(form, "effective_from"),
            effective_to: optional(form, "effective_to"),
            source_url: optional(form, "source_url"),
            publisher: optional(form, "publisher"),
            confirm: true,
          });
          await reload();
          onClose();
          toast.success("Details saved");
        }}
      >
        {locked ? (
          <Alert tone="info">The title is part of the published text and cannot change while this law is live. Unpublish it first to correct the title.</Alert>
        ) : d.chunk_set_id ? (
          <Alert tone="info">Changing the title rebuilds this document&apos;s chunks and embeddings, because every passage begins with it.</Alert>
        ) : null}
        <div className="lm-form-grid">
          <Field label="Title" name="title" value={d.title} maxLength={500} minLength={3} full hint="As printed on the law, for example: The Prisons Act, 1894" />
          <Field label="Type" name="instrument_type" value={d.instrument_type} options={Object.entries(TYPE_LABEL)} />
          <Field label="Processing" name="mode" value={d.mode} options={[["automatic", "Automatic"], ["manual", "Manual review"]]} />
        </div>
        <fieldset className="lm-fieldset">
          <legend className="lm-small lm-strong">Categories</legend>
          <div className="lib-chips">
            {taxonomy.categories.map((c) => (
              <label className="lib-chip" key={c.id}>
                <input type="checkbox" checked={chosen.includes(c.id)} onChange={() => setChosen(chosen.includes(c.id) ? chosen.filter((x) => x !== c.id) : [...chosen, c.id])} />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="lm-form-grid">
          <Field label="Published on" name="publication_date" type="date" value={d.publication_date || ""} required={false} />
          <Field label="In force from" name="effective_from" type="date" value={d.effective_from || ""} required={false} />
          <Field label="In force until" name="effective_to" type="date" value={d.effective_to || ""} required={false} />
          <Field label="Publisher" name="publisher" value={d.files[0]?.publisher || ""} required={false} maxLength={200} placeholder="Punjab Laws Online" />
          <Field label="Official source link" name="source_url" type="url" value={d.files[0]?.source_url || ""} required={false} maxLength={2000} full placeholder="https://" />
        </div>
      </Form>
    </Dialog>
  );
}
