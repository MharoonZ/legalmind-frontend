/** Types and helpers for the administrator's legal library (document ingestion). */
import { ApiError, statusMessage } from "./platform";

export type Stage = "upload" | "extraction" | "structure" | "chunks" | "embeddings" | "publication";
export type DocStatus = "queued" | "processing" | "needs_review" | "failed" | "ready" | "published" | "archived";
export type Mode = "automatic" | "manual";

export type LibraryDocument = {
  id: string;
  title: string;
  instrument_type: string;
  citation_key: string;
  edition_key: string;
  jurisdiction_id: string;
  jurisdiction_name: string;
  mode: Mode;
  metadata_confirmed: boolean;
  ingest_batch_id: string | null;
  archived_at: string | null;
  created_at: string;
  publication_date: string | null;
  effective_from: string | null;
  effective_to: string | null;
  file_count: number | null;
  page_count: number | null;
  byte_size: number | null;
  filename: string | null;
  file_id: string | null;
  ext_done: number;
  ext_total: number;
  ext_error: string | null;
  page_issues: number;
  revision_id: string | null;
  revision_number: number | null;
  review_state: string | null;
  structure_error: string | null;
  auto_review: { decision: string; reasons: string[]; warnings: number } | null;
  provision_count: number | null;
  revision_stale: boolean;
  chunk_set_id: string | null;
  chunk_count: number | null;
  chunk_error: string | null;
  embed_error: string | null;
  embed_done: number | null;
  embed_total: number | null;
  embedded_count: number;
  live_revision_id: string | null;
  categories: string[];
  category_ids: string[];
  stage: Stage;
  status: DocStatus;
  published: boolean;
  update_pending: boolean;
};

export type LibraryFile = {
  file_id: string;
  filename: string;
  page_count: number;
  byte_size: number;
  sha256: string;
  source_url: string | null;
  publisher: string | null;
  role: string;
  job_id: string | null;
  job_status: string | null;
  progress_done: number | null;
  progress_total: number | null;
  error_message: string | null;
  pending_corrections: Record<string, unknown> | null;
  extraction_id: string | null;
  extracted_at: string | null;
  engine_name: string | null;
  uploaded_by: string | null;
  outcomes: Record<string, number> | null;
  methods: Record<string, number> | null;
  extraction_attempts: number;
};

export type HistoryEvent = {
  at: string;
  kind: "job" | "review" | "admin";
  stage: string;
  status: string;
  attempt: number | null;
  detail: string | null;
  completed_at: string | null;
  actor: string | null;
};

export type DocumentDetail = LibraryDocument & {
  actions: string[];
  files: LibraryFile[];
  revisions: {
    id: string;
    revision_number: number;
    review_state: string;
    created_at: string;
    approved_at: string | null;
    approved_by: string | null;
    job_status: string | null;
    error_message: string | null;
    provision_count: number | null;
  }[];
  history: HistoryEvent[];
  embedding_profile: { name: string; model: string; dimension: number };
};

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  parent_id: string | null;
  law_count: number;
};
export type Jurisdiction = { id: string; code: string; name: string };
export type Taxonomy = { categories: Category[]; jurisdictions: Jurisdiction[] };

export type Job = {
  id: string;
  task_type: string;
  status: string;
  progress_done: number;
  progress_total: number | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  attempts: number;
  document_id: string | null;
  title: string | null;
  filename: string | null;
};

export type Overview = {
  totals: { documents: number; published: number; pages: number; chunks: number };
  by_status: Record<DocStatus, number>;
  by_stage: Record<Stage, Partial<Record<DocStatus, number>>>;
  by_category: { id: string; name: string; documents: number; published: number; failed: number; needs_review: number }[];
  queue: { task_type: string; status: string; n: number; oldest: string }[];
  worker: {
    mode: "inline" | "external" | "off";
    running: boolean | null;
    last_job_activity: string | null;
    oldest_queued: string | null;
    auto_approve: string;
    max_upload_mb: number;
    max_pages: number;
  };
  active_publication: { id: string; name: string; chunk_count: number; law_count: number; activated_at: string } | null;
  recent: Job[];
  failures: Job[];
  batches: { id: string; documents: number; created_at: string; finished: number; moving: number; needs_review: number; failed: number }[];
};

export type PublishJob = {
  id: string;
  status: string;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  name: string | null;
  law_count: number;
  added: string[];
  removed: string[];
  result: { activated: boolean; chunk_count: number; instrument_count: number } | null;
};
export type Publications = {
  publications: {
    id: string;
    name: string;
    status: string;
    chunk_count: number;
    law_count: number;
    notes: string | null;
    created_at: string;
    activated_at: string | null;
  }[];
  ready: LibraryDocument[];
  ready_total: number;
  job: PublishJob | null;
};

export const STAGES: [Stage, string][] = [
  ["upload", "Upload"],
  ["extraction", "Text extraction"],
  ["structure", "Legal structure"],
  ["chunks", "Chunks & keyword index"],
  ["embeddings", "Embeddings"],
  ["publication", "Publication"],
];
export const STATUS_LABEL: Record<DocStatus, string> = {
  queued: "Queued",
  processing: "Processing",
  needs_review: "Needs review",
  failed: "Failed",
  ready: "Ready to publish",
  published: "Published",
  archived: "Archived",
};
export const STATUS_TONE: Record<DocStatus, "neutral" | "success" | "warning" | "danger" | "info" | "primary"> = {
  queued: "neutral",
  processing: "info",
  needs_review: "warning",
  failed: "danger",
  ready: "primary",
  published: "success",
  archived: "neutral",
};
export const TYPE_LABEL: Record<string, string> = {
  act: "Act",
  ordinance: "Ordinance",
  rule: "Rules",
  regulation: "Regulation",
  other: "Other",
};
export const JOB_LABEL: Record<string, string> = {
  extract: "Text extraction",
  structure: "Legal structure",
  chunk: "Chunk generation",
  embed: "Embeddings",
  publish: "Publication",
};

/** How far a document has come: each stage is done, current, failed or still ahead. */
export function stageStates(doc: Pick<LibraryDocument, "stage" | "status">) {
  const current = STAGES.findIndex(([id]) => id === doc.stage);
  return STAGES.map(([id, label], index) => {
    let state: "done" | "current" | "failed" | "review" | "todo" = "todo";
    if (index < current || doc.status === "published") state = "done";
    else if (index === current)
      state = doc.status === "failed" ? "failed" : doc.status === "needs_review" ? "review" : "current";
    if (doc.status === "ready" && index === current) state = "review";
    return { id, label, state };
  });
}

export type UploadResult = {
  duplicate: boolean;
  existing_law: boolean;
  title_source: "document_text" | "pdf_properties" | "file_name" | "administrator" | null;
  document: LibraryDocument;
};

/** Upload one PDF with progress. Resolves with the registered document. */
export function uploadPdf(
  file: File,
  fields: Record<string, string>,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    form.append("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/platform/admin/corpus/uploads");
    request.setRequestHeader("X-LegalMind-Client", "web");
    request.responseType = "json";
    request.timeout = 300_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      const data = request.response as { detail?: unknown } | null;
      if (request.status >= 200 && request.status < 300 && data) {
        resolve(data as UploadResult);
        return;
      }
      if (request.status === 401) window.dispatchEvent(new Event("session-ended"));
      const detail = typeof data?.detail === "string" ? data.detail : statusMessage(request.status);
      reject(new ApiError(detail, request.status));
    };
    request.onerror = () => reject(new ApiError(statusMessage(0), 0));
    request.ontimeout = () => reject(new ApiError(statusMessage(408), 408));
    request.onabort = () => reject(new ApiError("Upload cancelled.", 0));
    signal?.addEventListener("abort", () => request.abort());
    request.send(form);
  });
}

export const previewUrl = (fileId: string, page: number) =>
  `/api/platform/admin/corpus/files/${fileId}/pages/${page}/preview`;

/** True when `value` is a timestamp from the last `ms` milliseconds. */
export function within(value: string | null | undefined, ms: number) {
  return Boolean(value) && Date.now() - new Date(value as string).getTime() < ms;
}

/** "1 page", "12 pages". */
export function count(n: number | null | undefined, noun: string) {
  const value = n ?? 0;
  return `${value.toLocaleString()} ${noun}${value === 1 ? "" : "s"}`;
}
