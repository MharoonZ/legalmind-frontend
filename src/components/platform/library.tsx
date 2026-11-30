"use client";
/** Legal library: the administrator's document ingestion and publication workspace. */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, date, errorMessage, fileSize, relative } from "@/lib/platform";
import {
  JOB_LABEL,
  STAGES,
  STATUS_LABEL,
  TYPE_LABEL,
  count,
  uploadPdf,
  within,
  type Category,
  type DocStatus,
  type Job,
  type LibraryDocument,
  type Mode,
  type Overview,
  type Publications,
  type Taxonomy,
  type UploadResult,
} from "@/lib/library";
import { Icon } from "./icons";
import { DocStatusBadge, StageDots, isMoving, useLive } from "./library-shared";
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataState,
  Dialog,
  EmptyState,
  Field,
  Form,
  Menu,
  PageHeader,
  SearchInput,
  Stat,
  StatusBadge,
  Tabs,
  optional,
  text,
  useAction,
  useDebounced,
  useTab,
  useToast,
} from "./ui";

const TABS = [
  ["overview", "Overview"],
  ["documents", "Documents"],
  ["publish", "Publish"],
  ["categories", "Categories"],
  ["activity", "Activity"],
] as const;
type Filters = { status: string; stage: string; category: string; mode: string; batch: string; q: string };
const NO_FILTERS: Filters = { status: "", stage: "", category: "", mode: "", batch: "", q: "" };

export function Library() {
  const [tab, setTab] = useTab(TABS.map(([id]) => id));
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [uploading, setUploading] = useState(false);
  const taxonomy = useLive<Taxonomy>("/admin/corpus/categories");
  const overview = useLive<Overview>("/admin/corpus/overview", tab === "overview" ? 6000 : 0);
  const show = (next: Partial<Filters>) => {
    setFilters({ ...NO_FILTERS, ...next });
    setTab("documents");
  };
  const counts = overview.data?.by_status;
  return (
    <>
      <PageHeader
        title="Legal library"
        subtitle="Upload laws, follow each one through processing, review the results and publish them to the AI assistant."
        breadcrumbs={[{ label: "Administration", href: "/admin" }, { label: "Legal library" }]}
        actions={
          <Button icon="upload" onClick={() => setUploading(true)}>
            Upload PDFs
          </Button>
        }
      />
      <Tabs
        label="Legal library sections"
        value={tab}
        onChange={setTab}
        tabs={TABS.map(([id, label]) => ({
          id,
          label,
          count:
            id === "documents"
              ? (counts?.needs_review || 0) + (counts?.failed || 0) || undefined
              : id === "publish"
                ? counts?.ready || undefined
                : undefined,
        }))}
      />
      <div className="lm-tab-panel" role="tabpanel" key={tab}>
        {tab === "overview" ? (
          <DataState result={overview}>{(data) => <OverviewTab data={data} show={show} reload={overview.reload} />}</DataState>
        ) : tab === "documents" ? (
          <DocumentsTab filters={filters} setFilters={setFilters} categories={taxonomy.data?.categories || []} />
        ) : tab === "publish" ? (
          <PublishTab />
        ) : tab === "categories" ? (
          <DataState result={taxonomy}>{(data) => <CategoriesTab data={data} reload={taxonomy.reload} show={show} />}</DataState>
        ) : (
          <ActivityTab />
        )}
      </div>
      {uploading && taxonomy.data && (
        <UploadDialog
          taxonomy={taxonomy.data}
          limits={overview.data?.worker}
          onClose={(batch) => {
            setUploading(false);
            void overview.reload();
            if (batch) show({ batch });
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ overview */
function stalled(data: Overview) {
  const oldest = data.worker.oldest_queued;
  const running = data.queue.some((row) => row.status === "running");
  return Boolean(oldest) && !running && !within(oldest, 120_000);
}

function OverviewTab({ data, show, reload }: { data: Overview; show: (f: Partial<Filters>) => void; reload: () => Promise<void> }) {
  const { busy, run } = useAction();
  const s = data.by_status;
  const live = data.active_publication;
  return (
    <div className="lm-stack loose">
      {data.worker.mode === "off" && (
        <Alert tone="warning" title="Processing is switched off on this server">
          Uploaded documents will stay queued until the server runs with CORPUS_WORKER=inline or a separate library worker is started.
        </Alert>
      )}
      {data.worker.mode !== "off" && stalled(data) && (
        <Alert tone="warning" title="Queued work is not being picked up">
          {data.worker.mode === "external"
            ? "Nothing has started for over two minutes. Check that the library worker process is running."
            : "Nothing has started for over two minutes. The server may be restarting; if this persists, check its logs."}
        </Alert>
      )}
      <div className="lm-stats lib-stats lm-stagger">
        <Stat label="Documents" value={data.totals.documents} icon="book" hint={count(data.totals.pages, "page")} />
        <Stat label="Published" value={data.totals.published} icon="checkCircle" hint={live ? `Live: ${live.law_count} laws` : "Nothing is live yet"} />
        <Stat label="Awaiting review" value={s.needs_review} icon="eye" attention={s.needs_review > 0} hint={s.needs_review ? "Your decision is needed" : "Nothing waiting"} />
        <Stat label="Processing" value={s.processing + s.queued} icon="activity" hint={`${s.queued} queued · ${s.processing} running`} />
        <Stat label="Failed" value={s.failed} icon="alert" attention={s.failed > 0} hint={s.failed ? "Open to see the error" : "No failures"} />
        <Stat label="Ready to publish" value={s.ready} icon="send" attention={s.ready > 0} hint={s.ready ? "Review and publish" : "Nothing waiting"} />
      </div>
      <Card title="Pipeline by stage" flush>
        <div className="lm-table-wrap">
          <table className="lm-table lib-matrix">
            <thead>
              <tr>
                <th>Stage</th>
                <th className="num">Queued</th>
                <th className="num">Processing</th>
                <th className="num">Needs review</th>
                <th className="num">Failed</th>
              </tr>
            </thead>
            <tbody>
              {STAGES.filter(([id]) => id !== "upload" && id !== "publication").map(([id, label]) => (
                <tr key={id}>
                  <td>{label}</td>
                  {(["queued", "processing", "needs_review", "failed"] as DocStatus[]).map((status) => {
                    const count = data.by_stage[id]?.[status] || 0;
                    const tone = status === "failed" ? "danger" : status === "needs_review" ? "warning" : status === "processing" ? "info" : undefined;
                    return (
                      <td className="num" key={status}>
                        {count ? (
                          <button data-tone={tone} onClick={() => show({ stage: id, status })} aria-label={`${count} ${STATUS_LABEL[status].toLowerCase()} at ${label}`}>
                            {count}
                          </button>
                        ) : (
                          <span>–</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="lm-cols-2">
        <Card title="Documents by category" flush>
          <div className="lm-list">
            {data.by_category.map((c) => (
              <button key={c.id} className="lm-list-item" onClick={() => show({ category: c.id })}>
                <span className="lm-list-main">
                  <span className="lm-list-title">{c.name}</span>
                  <span className="lm-list-meta">
                    {c.published} of {c.documents} published
                    {c.needs_review ? ` · ${c.needs_review} to review` : ""}
                    {c.failed ? ` · ${c.failed} failed` : ""}
                  </span>
                </span>
                <Badge plain>{c.documents}</Badge>
                <Icon name="chevronRight" size={16} />
              </button>
            ))}
            {!data.by_category.length && <EmptyState icon="folder" title="No categories yet">Add a category before uploading.</EmptyState>}
          </div>
        </Card>
        <Card title="Live publication">
          {live ? (
            <div className="lm-stack tight">
              <span className="lm-strong">{live.name}</span>
              <span className="lm-small lm-subtle">
                {live.law_count} laws · {live.chunk_count.toLocaleString()} searchable passages · live since {date(live.activated_at)}
              </span>
              <span className="lm-small">The AI assistant answers only from this publication.</span>
            </div>
          ) : (
            <EmptyState icon="send" title="Nothing is published yet">
              The AI assistant has no laws to answer from until you publish.
            </EmptyState>
          )}
        </Card>
      </div>
      {data.batches.length > 0 && (
        <Card title="Recent bulk uploads" flush>
          <div className="lm-list">
            {data.batches.map((b) => (
              <button key={b.id} className="lm-list-item" onClick={() => show({ batch: b.id })}>
                <span className="lm-list-main">
                  <span className="lm-list-title">{count(b.documents, "document")} · {date(b.created_at)}</span>
                  <span className="lm-list-meta">
                    {b.finished} processed
                    {b.moving ? ` · ${b.moving} in progress` : ""}
                    {b.needs_review ? ` · ${b.needs_review} to review` : ""}
                    {b.failed ? ` · ${b.failed} failed` : ""}
                  </span>
                  <span className="lm-progress" data-tone={b.finished === b.documents ? "success" : undefined} role="progressbar" aria-label="Documents processed" aria-valuenow={b.finished} aria-valuemin={0} aria-valuemax={b.documents}>
                    <i style={{ width: `${(b.finished / b.documents) * 100}%` }} />
                  </span>
                </span>
                <Icon name="chevronRight" size={16} />
              </button>
            ))}
          </div>
        </Card>
      )}
      <div className="lm-cols-2">
        <Card title="Recent activity" flush>
          <JobList jobs={data.recent} empty="Nothing has been processed yet" />
        </Card>
        <Card title="Latest failures" flush>
          <JobList
            jobs={data.failures}
            empty="No failed jobs"
            action={(job) =>
              job.task_type !== "structure" && (
                <Button
                  size="small"
                  variant="secondary"
                  busy={busy === job.id}
                  onClick={() => run(job.id, async () => { await api(`/admin/corpus/jobs/${job.id}/retry`, {}); await reload(); }, "Queued again")}
                >
                  Retry
                </Button>
              )
            }
          />
        </Card>
      </div>
    </div>
  );
}

function JobList({ jobs, empty, action }: { jobs: Job[]; empty: string; action?: (job: Job) => React.ReactNode }) {
  if (!jobs.length) return <EmptyState icon="activity" title={empty} />;
  return (
    <div className="lm-list">
      {jobs.map((job) => (
        <div className="lm-list-item" key={job.id}>
          <span className="lm-list-main">
            <span className="lm-list-title">
              {job.document_id ? <Link href={`/admin/library/${job.document_id}`}>{job.title || job.filename}</Link> : job.title || "Publication"}
            </span>
            <span className="lm-list-meta">
              {JOB_LABEL[job.task_type] || job.task_type} · {relative(job.completed_at || job.started_at || job.created_at)}
              {job.attempts > 1 ? ` · attempt ${job.attempts}` : ""}
            </span>
            {job.status === "failed" && job.error_message && <span className="lib-error">{job.error_message.slice(0, 220)}</span>}
          </span>
          <StatusBadge status={job.status === "running" ? "IN_PROGRESS" : job.status === "failed" ? "REJECTED" : job.status === "queued" ? "PENDING" : "COMPLETED"} />
          {action?.(job)}
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- documents */
const PAGE = 50;
type DocumentPage = { total: number; documents: LibraryDocument[] };
const BULK: [string, string, Record<string, string>?][] = [
  ["retry", "Retry failed stage"],
  ["approve_extraction", "Approve extraction"],
  ["approve_chunks", "Approve chunks"],
  ["set_mode", "Switch to automatic", { mode: "automatic" }],
  ["set_mode", "Switch to manual review", { mode: "manual" }],
  ["archive", "Archive"],
];

function DocumentsTab({ filters, setFilters: applyFilters, categories }: { filters: Filters; setFilters: (f: Filters) => void; categories: Category[] }) {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [refused, setRefused] = useState<{ id: string; reason: string }[]>([]);
  const query = useDebounced(filters.q);
  const { busy, run } = useAction();
  const toast = useToast();
  const path = useMemo(() => {
    const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
    for (const key of ["status", "stage", "category", "mode", "batch"] as const) if (filters[key]) params.set(key, filters[key]);
    if (query.trim()) params.set("q", query.trim());
    return "/admin/corpus/documents?" + params;
  }, [filters, query, offset]);
  const result = useLive<DocumentPage>(path, 5000, (data) => Boolean(data?.documents.some((d) => isMoving(d.status))));
  const rows = result.data?.documents;
  // A new filter starts again from the first page with nothing selected.
  const setFilters = (next: Filters) => {
    setOffset(0);
    setSelected(new Set());
    applyFilters(next);
  };
  const set = (key: keyof Filters) => (event: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, [key]: event.target.value });
  const allSelected = Boolean(rows?.length) && rows!.every((d) => selected.has(d.id));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  const apply = (action: string, extra?: Record<string, string>) =>
    run("bulk", async () => {
      const outcome = await api<{ applied: number; refused: { id: string; reason: string }[] }>("/admin/corpus/documents/bulk", {
        ids: [...selected],
        action,
        ...extra,
      });
      setRefused(outcome.refused);
      setSelected(new Set());
      await result.reload();
      toast.success(`Applied to ${outcome.applied} document${outcome.applied === 1 ? "" : "s"}` + (outcome.refused.length ? `; ${outcome.refused.length} skipped` : ""));
    });
  const active = Object.values({ ...filters, q: "" }).some(Boolean) || Boolean(query.trim());
  return (
    <div className="lm-stack">
      <div className="lib-filters">
        <SearchInput value={filters.q} onChange={(q) => setFilters({ ...filters, q })} placeholder="Search by title or file name" />
        <select className="lm-input" aria-label="Status" value={filters.status} onChange={set("status")}>
          <option value="">Any status</option>
          {(Object.keys(STATUS_LABEL) as DocStatus[]).map((id) => (
            <option key={id} value={id}>{STATUS_LABEL[id]}</option>
          ))}
        </select>
        <select className="lm-input" aria-label="Stage" value={filters.stage} onChange={set("stage")}>
          <option value="">Any stage</option>
          {STAGES.filter(([id]) => id !== "upload").map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
        <select className="lm-input" aria-label="Category" value={filters.category} onChange={set("category")}>
          <option value="">Any category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select className="lm-input" aria-label="Processing mode" value={filters.mode} onChange={set("mode")}>
          <option value="">Any mode</option>
          <option value="automatic">Automatic</option>
          <option value="manual">Manual review</option>
        </select>
        {active && (
          <Button variant="ghost" size="small" icon="x" onClick={() => setFilters(NO_FILTERS)}>
            Clear
          </Button>
        )}
      </div>
      {filters.batch && (
        <Alert tone="info" action={<Button size="small" variant="secondary" onClick={() => setFilters({ ...filters, batch: "" })}>Show all documents</Button>}>
          Showing the documents of one bulk upload.
        </Alert>
      )}
      {selected.size > 0 && (
        <div className="lm-row between">
          <span className="lm-small lm-strong">{selected.size} selected</span>
          <Menu label="Bulk actions" trigger={<span className="lm-button secondary small" aria-busy={busy === "bulk" || undefined}>Apply to selected <Icon name="chevronDown" size={15} /></span>}>
            {BULK.map(([action, label, extra]) => (
              <button key={label} className="lm-menu-item" role="menuitem" onClick={() => apply(action, extra)}>
                {label}
              </button>
            ))}
          </Menu>
        </div>
      )}
      {refused.length > 0 && (
        <Alert tone="warning" title={`${refused.length} document${refused.length === 1 ? " was" : "s were"} skipped`} action={<Button size="small" variant="ghost" onClick={() => setRefused([])}>Dismiss</Button>}>
          {refused[0].reason}
          {refused.length > 1 ? " Others were skipped for the same kind of reason." : ""}
        </Alert>
      )}
      <Card flush>
        <DataState result={result}>
          {(data) =>
            !data.documents.length ? (
              <EmptyState icon="book" title={active ? "No documents match these filters" : "No documents yet"}>
                {active ? "Clear the filters to see every document." : "Upload PDFs to start building the library."}
              </EmptyState>
            ) : (
              <div className="lm-table-wrap">
                <table className="lm-table responsive lib-docs">
                  <thead>
                    <tr>
                      <th className="lib-check-cell">
                        <input
                          type="checkbox"
                          aria-label="Select every document on this page"
                          checked={allSelected}
                          onChange={() => setSelected(allSelected ? new Set() : new Set(data.documents.map((d) => d.id)))}
                        />
                      </th>
                      <th>Document</th>
                      <th>Category</th>
                      <th>Progress</th>
                      <th>Status</th>
                      <th>Mode</th>
                      <th>Added</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.documents.map((d) => (
                      <tr key={d.id}>
                        <td className="lib-check-cell">
                          <input type="checkbox" aria-label={`Select ${d.title}`} checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
                        </td>
                        <td data-label="Document">
                          <Link className="lm-row-link" href={`/admin/library/${d.id}`}>{d.title}</Link>
                          <div className="lm-tiny lm-subtle">
                            {TYPE_LABEL[d.instrument_type] || d.instrument_type} · {d.filename || "no file"} · {count(d.page_count, "page")}
                            {!d.metadata_confirmed && " · title unconfirmed"}
                          </div>
                        </td>
                        <td data-label="Category">{d.categories.join(", ") || "—"}</td>
                        <td data-label="Progress">
                          <StageDots doc={d} />
                          <div className="lm-tiny lm-subtle">{STAGES.find(([id]) => id === d.stage)?.[1]}</div>
                        </td>
                        <td data-label="Status">
                          <DocStatusBadge status={d.status} />
                          {d.update_pending && <div className="lm-tiny lm-subtle">Earlier revision is live</div>}
                        </td>
                        <td data-label="Mode">{d.mode === "automatic" ? "Automatic" : "Manual"}</td>
                        <td data-label="Added">{relative(d.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </DataState>
      </Card>
      {result.data && result.data.total > PAGE && (
        <div className="lm-row between">
          <span className="lm-small lm-subtle">
            {offset + 1}–{Math.min(offset + PAGE, result.data.total)} of {result.data.total}
          </span>
          <span className="lm-row">
            <Button variant="secondary" size="small" icon="chevronLeft" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</Button>
            <Button variant="secondary" size="small" iconRight="chevronRight" disabled={offset + PAGE >= result.data.total} onClick={() => setOffset(offset + PAGE)}>Next</Button>
          </span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- upload */
type Item = { key: string; file: File; state: "waiting" | "uploading" | "done" | "duplicate" | "failed"; progress: number; message: string; result?: UploadResult };
const PARALLEL = 3;

function UploadDialog({ taxonomy, limits, onClose }: { taxonomy: Taxonomy; limits?: Overview["worker"]; onClose: (batch?: string) => void }) {
  const maxBytes = (limits?.max_upload_mb || 100) * 1024 * 1024;
  const [items, setItems] = useState<Item[]>([]);
  const [chosen, setChosen] = useState<string[]>(taxonomy.categories.length === 1 ? [taxonomy.categories[0].id] : []);
  const [jurisdiction, setJurisdiction] = useState(taxonomy.jurisdictions[0]?.id || "");
  const [mode, setMode] = useState<Mode>("automatic");
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState("");
  const batch = useRef("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const patch = (key: string, change: Partial<Item>) => setItems((old) => old.map((item) => (item.key === key ? { ...item, ...change } : item)));
  function add(list: FileList | null) {
    if (!list) return;
    const known = new Set(items.map((item) => item.key));
    const next: Item[] = [];
    let skipped = 0;
    for (const file of Array.from(list)) {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (known.has(key)) continue;
      known.add(key);
      if (!/\.pdf$/i.test(file.name) || !file.size || file.size > maxBytes) {
        skipped += 1;
        continue;
      }
      next.push({ key, file, state: "waiting", progress: 0, message: "" });
    }
    setProblem(skipped ? `${skipped} file${skipped === 1 ? " was" : "s were"} skipped: only PDF files up to ${limits?.max_upload_mb || 100} MB can be uploaded.` : "");
    setItems((old) => [...old, ...next]);
  }
  async function start() {
    if (!chosen.length || !jurisdiction) {
      setProblem("Choose at least one category and a jurisdiction first.");
      return;
    }
    setProblem("");
    setRunning(true);
    batch.current ||= crypto.randomUUID();
    abort.current = new AbortController();
    const queue = items.filter((item) => item.state === "waiting" || item.state === "failed");
    const fields = { category_ids: chosen.join(","), jurisdiction_id: jurisdiction, mode, batch_id: batch.current };
    // Each file is its own request, so one bad PDF never stops the others.
    const work = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const { key, file } = item;
        patch(key, { state: "uploading", progress: 0, message: "" });
        for (let attempt = 1; ; attempt += 1) {
          try {
            const result = await uploadPdf(file, fields, (progress) => patch(key, { progress }), abort.current?.signal);
            patch(key, {
              state: result.duplicate ? "duplicate" : "done",
              progress: 1,
              result,
              message: result.duplicate
                ? "Already in the library; nothing was added."
                : result.existing_law
                  ? "Added as another edition of a law that is already in the library."
                  : result.title_source === "file_name"
                    ? "The title could not be read from the PDF. Confirm it before this law is chunked."
                    : "",
            });
            break;
          } catch (error) {
            const status = (error as { status?: number }).status;
            if ((status === 429 || status === 503) && attempt < 4 && !abort.current?.signal.aborted) {
              await new Promise((resolve) => setTimeout(resolve, attempt * 4000));
              continue;
            }
            patch(key, { state: "failed", message: errorMessage(error) });
            break;
          }
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, work));
    setRunning(false);
  }
  const done = items.filter((item) => item.state === "done" || item.state === "duplicate").length;
  // Duplicates were already in the library, so only new documents make a batch worth showing.
  const added = items.some((item) => item.state === "done");
  const failed = items.filter((item) => item.state === "failed").length;
  const waiting = items.filter((item) => item.state === "waiting").length;
  const finished = items.length > 0 && !running && waiting === 0;
  const total = items.reduce((sum, item) => sum + item.file.size, 0);
  const sent = items.reduce((sum, item) => sum + item.file.size * (item.state === "failed" ? 0 : item.progress), 0);
  return (
    <Dialog
      open
      wide
      onClose={() => !running && onClose(added ? batch.current : undefined)}
      title="Upload legal PDFs"
      description="Add one file or a whole collection. Each PDF becomes a document and is processed in the background."
      footer={
        <>
          <Button variant="secondary" disabled={running} onClick={() => onClose(added ? batch.current : undefined)}>
            {finished && added ? "View uploaded documents" : "Close"}
          </Button>
          {!finished && (
            <Button icon="upload" busy={running} disabled={!items.length || running} onClick={start}>
              {running ? `Uploading ${done + failed + 1} of ${items.length}` : `Upload ${items.length || ""} file${items.length === 1 ? "" : "s"}`}
            </Button>
          )}
          {finished && failed > 0 && <Button icon="refresh" onClick={start}>Retry {failed} failed</Button>}
        </>
      }
    >
      <div className="lm-stack">
        <fieldset className="lm-fieldset" disabled={running}>
          <legend className="lm-small lm-strong">Categories</legend>
          {taxonomy.categories.length ? (
            <div className="lib-chips">
              {taxonomy.categories.map((c) => (
                <label className="lib-chip" key={c.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(c.id)}
                    onChange={() => setChosen(chosen.includes(c.id) ? chosen.filter((id) => id !== c.id) : [...chosen, c.id])}
                  />
                  {c.name}
                </label>
              ))}
            </div>
          ) : (
            <Alert tone="warning">Create a category in the Categories tab before uploading.</Alert>
          )}
        </fieldset>
        <div className="lm-field">
          <label htmlFor="upload-jurisdiction">Jurisdiction</label>
          <select id="upload-jurisdiction" className="lm-input" value={jurisdiction} disabled={running} onChange={(event) => setJurisdiction(event.target.value)}>
            {taxonomy.jurisdictions.map((j) => (
              <option key={j.id} value={j.id}>{j.name}</option>
            ))}
          </select>
        </div>
        <fieldset className="lm-fieldset" disabled={running}>
          <legend className="lm-small lm-strong">Processing</legend>
          <div className="lm-choice-grid">
            <label className="lm-choice">
              <input type="radio" name="mode" checked={mode === "automatic"} onChange={() => setMode("automatic")} />
              <span className="lm-strong">Automatic</span>
              <small>Runs every stage and stops only if a check fails. You approve the publication.</small>
            </label>
            <label className="lm-choice">
              <input type="radio" name="mode" checked={mode === "manual"} onChange={() => setMode("manual")} />
              <span className="lm-strong">Manual review</span>
              <small>Waits for your approval after extraction, structure and chunking.</small>
            </label>
          </div>
        </fieldset>
        <label
          className="lm-dropzone"
          data-active={dragging}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); if (!running) add(event.dataTransfer.files); }}
        >
          <Icon name="upload" size={20} />
          <span className="lm-strong">Choose PDF files or drop them here</span>
          <span className="lm-tiny">PDF only · up to {limits?.max_upload_mb || 100} MB and {(limits?.max_pages || 2000).toLocaleString()} pages each · scanned PDFs are read with OCR</span>
          <input type="file" accept=".pdf,application/pdf" multiple disabled={running} onChange={(event) => { add(event.target.files); event.target.value = ""; }} />
        </label>
        {problem && <Alert tone="warning">{problem}</Alert>}
        {items.length > 0 && (
          <>
            <div className="lm-row between">
              <span className="lm-small">
                {done} of {items.length} uploaded{failed ? ` · ${failed} failed` : ""} · {fileSize(total)}
              </span>
              {!running && !finished && <Button variant="ghost" size="small" onClick={() => setItems([])}>Clear list</Button>}
            </div>
            <div className="lm-progress" data-tone={finished && !failed ? "success" : undefined} role="progressbar" aria-label="Overall upload progress" aria-valuenow={Math.round((sent / (total || 1)) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${(sent / (total || 1)) * 100}%` }} />
            </div>
            <div className="lib-queue">
              {items.map((item) => (
                <div className="lib-queue-row" key={item.key}>
                  <span className="lm-truncate">
                    {item.result ? <Link href={`/admin/library/${item.result.document.id}`} target="_blank">{item.result.document.title}</Link> : item.file.name}
                  </span>
                  {item.state === "waiting" ? (
                    running ? <span className="lm-tiny lm-subtle">Waiting</span> : (
                      <Button variant="ghost" size="small" icon="x" label={`Remove ${item.file.name}`} onClick={() => setItems(items.filter((other) => other.key !== item.key))} />
                    )
                  ) : item.state === "uploading" ? (
                    <span className="lm-tiny">{Math.round(item.progress * 100)}%</span>
                  ) : (
                    <Badge tone={item.state === "failed" ? "danger" : item.state === "duplicate" ? "neutral" : "success"}>
                      {item.state === "failed" ? "Failed" : item.state === "duplicate" ? "Duplicate" : "Uploaded"}
                    </Badge>
                  )}
                  {item.state === "uploading" && <div className="lm-progress"><i style={{ width: `${item.progress * 100}%` }} /></div>}
                  {(item.message || item.result) && <small>{item.result ? `${item.file.name}${item.message ? " · " + item.message : ""}` : item.message}</small>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------- publish */
function PublishTab() {
  const result = useLive<Publications>("/admin/corpus/publications", 4000, (data) => ["queued", "running"].includes(data?.job?.status || ""));
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<"publish" | { id: string; name: string } | null>(null);
  const job = result.data?.job;
  const pending = job?.status === "queued" || job?.status === "running";
  return (
    <DataState result={result}>
      {(data) => {
        const picked = data.ready.filter((d) => !excluded.has(d.id));
        const live = data.publications.find((p) => p.status === "active");
        return (
          <div className="lm-stack loose">
            {pending && job && (
              <Alert tone="info" title={`Preparing “${job.name}”`}>
                <span className="lm-row"><span className="lm-spinner" /> Every law in the publication is being re-validated against its source before it goes live. This can take a few minutes.</span>
              </Alert>
            )}
            {job?.status === "failed" && (
              <Alert tone="danger" title={`“${job.name}” was not published`}>
                <span className="lib-error">{job.error_message}</span>
                <br />The previous publication is still live. Fix the document named above, then publish again.
              </Alert>
            )}
            {job?.status === "completed" && job.result?.activated && within(job.completed_at, 3_600_000) && (
              <Alert tone="success" title={`“${job.name}” is live`}>
                {job.result.instrument_count} laws and {job.result.chunk_count.toLocaleString()} passages are now available to the AI assistant.
              </Alert>
            )}
            <Card
              title={`Ready to publish (${data.ready_total})`}
              flush
              actions={
                <Button icon="send" size="small" disabled={!picked.length || pending} onClick={() => setConfirm("publish")}>
                  Publish {picked.length || ""} law{picked.length === 1 ? "" : "s"}
                </Button>
              }
            >
              {data.ready.length ? (
                <div className="lm-list">
                  {data.ready.map((d) => (
                    <label className="lm-list-item" key={d.id} style={{ cursor: "pointer" }}>
                      <input type="checkbox" checked={!excluded.has(d.id)} onChange={() => { const next = new Set(excluded); if (!next.delete(d.id)) next.add(d.id); setExcluded(next); }} style={{ width: 16, height: 16, accentColor: "var(--primary)" }} />
                      <span className="lm-list-main">
                        <span className="lm-list-title">{d.title}</span>
                        <span className="lm-list-meta">
                          {d.categories.join(", ") || "Uncategorised"} · {count(d.chunk_count, "passage")} · {count(d.page_count, "page")}
                          {d.published ? " · replaces the revision that is live now" : ""}
                          {d.auto_review?.warnings ? ` · ${d.auto_review.warnings} audit warning${d.auto_review.warnings === 1 ? "" : "s"} accepted automatically` : ""}
                        </span>
                      </span>
                      <Link className="lm-link lm-small" href={`/admin/library/${d.id}`}>Review</Link>
                    </label>
                  ))}
                </div>
              ) : (
                <EmptyState icon="send" title="Nothing is waiting to be published">
                  Documents appear here once every processing stage has completed.
                </EmptyState>
              )}
            </Card>
            <Card title="Publication history" flush>
              {data.publications.length ? (
                <div className="lm-table-wrap">
                  <table className="lm-table responsive">
                    <thead>
                      <tr><th>Publication</th><th className="num">Laws</th><th className="num">Passages</th><th>Status</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr>
                    </thead>
                    <tbody>
                      {data.publications.map((p) => (
                        <tr key={p.id}>
                          <td data-label="Publication"><span className="lm-strong">{p.name}</span>{p.notes && <div className="lm-tiny lm-subtle lm-clamp-2">{p.notes}</div>}</td>
                          <td data-label="Laws" className="num">{p.law_count}</td>
                          <td data-label="Passages" className="num">{p.chunk_count.toLocaleString()}</td>
                          <td data-label="Status"><Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status === "active" ? "Live" : p.status === "retired" ? "Replaced" : "Sealed"}</Badge></td>
                          <td data-label="Created">{date(p.created_at)}</td>
                          <td className="num">
                            {p.status !== "active" && live && (
                              <Button size="small" variant="secondary" disabled={pending} onClick={() => setConfirm({ id: p.id, name: p.name })}>Make live</Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon="scroll" title="No publications yet" />
              )}
            </Card>
            <ConfirmDialog
              open={confirm !== null}
              onClose={() => setConfirm(null)}
              title={confirm === "publish" ? `Publish ${picked.length} law${picked.length === 1 ? "" : "s"}?` : `Make “${confirm?.name || ""}” live again?`}
              confirmLabel={confirm === "publish" ? "Publish" : "Make live"}
              onConfirm={async () => {
                if (confirm === "publish") await api("/admin/corpus/publications", { add: picked.map((d) => d.id), remove: [] });
                else if (confirm) await api(`/admin/corpus/publications/${confirm.id}/activate`, {});
                setExcluded(new Set());
                await result.reload();
              }}
            >
              {confirm === "publish"
                ? `A new publication will be sealed containing ${live ? `the ${live.law_count} laws that are live now plus ` : ""}the selected ${picked.length}. Every law is validated against its source first; if validation fails nothing changes. Once live, the AI assistant can answer from these laws.`
                : "The AI assistant will switch back to this earlier publication after it passes validation again. Laws published after it will no longer be answered from."}
            </ConfirmDialog>
          </div>
        );
      }}
    </DataState>
  );
}

/* ---------------------------------------------------------------- categories */
function CategoriesTab({ data, reload, show }: { data: Taxonomy; reload: () => Promise<void>; show: (f: Partial<Filters>) => void }) {
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [removing, setRemoving] = useState<Category | null>(null);
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const top = data.categories.filter((c) => !c.parent_id);
  const name = (id: string | null) => data.categories.find((c) => c.id === id)?.name;
  return (
    <div className="lm-stack loose">
      <Card title="Legal categories" flush actions={<Button size="small" icon="plus" onClick={() => setEditing("new")}>New category</Button>}>
        {data.categories.length ? (
          <div className="lm-table-wrap">
            <table className="lm-table responsive">
              <thead>
                <tr><th>Category</th><th>Description</th><th className="num">Laws</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {data.categories.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Category"><span className="lm-strong">{c.name}</span>{c.parent_id && <div className="lm-tiny lm-subtle">Within {name(c.parent_id)}</div>}</td>
                    <td data-label="Description">{c.description || "—"}</td>
                    <td data-label="Laws" className="num">{c.law_count ? <button className="lm-link" onClick={() => show({ category: c.id })}>{c.law_count}</button> : 0}</td>
                    <td className="num">
                      <span className="lm-row end nowrap">
                        <Button size="small" variant="ghost" icon="pen" label={`Edit ${c.name}`} onClick={() => setEditing(c)} />
                        <Button size="small" variant="ghost" icon="trash" label={`Delete ${c.name}`} disabled={c.law_count > 0} onClick={() => setRemoving(c)} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="folder" title="No categories yet">Create categories such as Criminal Law, Family Law or Tax Law, then assign them when uploading.</EmptyState>
        )}
      </Card>
      <Card title="Jurisdictions" actions={<Button size="small" variant="secondary" icon="plus" onClick={() => setAdding(true)}>Add jurisdiction</Button>}>
        <div className="lib-chips">
          {data.jurisdictions.map((j) => (
            <Badge key={j.id} plain>{j.name} ({j.code})</Badge>
          ))}
          {!data.jurisdictions.length && <span className="lm-small lm-subtle">Add the jurisdiction your laws belong to, for example Punjab, Pakistan (PK-PB).</span>}
        </div>
      </Card>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "New category" : "Edit category"}>
        {editing !== null && (
          <Form
            submit={editing === "new" ? "Create category" : "Save changes"}
            onCancel={() => setEditing(null)}
            onSubmit={async (form) => {
              await api("/admin/corpus/categories" + (editing === "new" ? "" : "/" + editing.id), {
                name: text(form, "name"),
                description: optional(form, "description"),
                parent_id: optional(form, "parent_id"),
              });
              setEditing(null);
              await reload();
              toast.success("Category saved");
            }}
          >
            <Field label="Name" name="name" value={editing === "new" ? "" : editing.name} maxLength={200} minLength={2} placeholder="Family Law" />
            <Field label="Description" name="description" value={editing === "new" ? "" : editing.description || ""} required={false} rows={2} maxLength={2000} />
            <Field
              label="Parent category"
              name="parent_id"
              required={false}
              value={editing === "new" ? "" : editing.parent_id || ""}
              options={[["", "None (top level)"], ...top.filter((c) => editing === "new" || c.id !== editing.id).map((c) => [c.id, c.name] as const)]}
            />
          </Form>
        )}
      </Dialog>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add jurisdiction">
        <Form
          submit="Add jurisdiction"
          onCancel={() => setAdding(false)}
          onSubmit={async (form) => {
            await api("/admin/corpus/jurisdictions", { code: text(form, "code"), name: text(form, "name") });
            setAdding(false);
            await reload();
            toast.success("Jurisdiction added");
          }}
        >
          <Field label="Name" name="name" maxLength={200} minLength={2} placeholder="Sindh, Pakistan" />
          <Field label="Code" name="code" maxLength={50} minLength={2} placeholder="PK-SD" hint="Letters, numbers and hyphens. It cannot be changed later." />
        </Form>
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Delete “${removing?.name}”?`}
        confirmLabel="Delete category"
        danger
        onConfirm={async () => {
          await api(`/admin/corpus/categories/${removing!.id}/delete`, {});
          await reload();
        }}
      >
        This category has no laws. Deleting it cannot be undone.
      </ConfirmDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ activity */
function ActivityTab() {
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const path = "/admin/corpus/jobs?limit=100" + (status ? "&status=" + status : "") + (type ? "&task_type=" + type : "");
  const result = useLive<{ jobs: Job[] }>(path, 6000);
  const { busy, run } = useAction();
  return (
    <div className="lm-stack">
      <div className="lib-filters">
        <select className="lm-input" aria-label="Job status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Any status</option>
          <option value="queued">Queued</option>
          <option value="running">Running</option>
          <option value="failed">Failed</option>
          <option value="completed">Completed</option>
        </select>
        <select className="lm-input" aria-label="Stage" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">Any stage</option>
          {Object.entries(JOB_LABEL).map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </div>
      <Card flush>
        <DataState result={result}>
          {(data) => (
            <JobList
              jobs={data.jobs}
              empty="No jobs match these filters"
              action={(job) =>
                job.status === "failed" && job.task_type !== "structure" ? (
                  <Button size="small" variant="secondary" busy={busy === job.id} onClick={() => run(job.id, async () => { await api(`/admin/corpus/jobs/${job.id}/retry`, {}); await result.reload(); }, "Queued again")}>
                    Retry
                  </Button>
                ) : job.status === "running" && job.progress_total ? (
                  <span className="lm-tiny lm-subtle">{job.progress_done}/{job.progress_total}</span>
                ) : null
              }
            />
          )}
        </DataState>
      </Card>
    </div>
  );
}
