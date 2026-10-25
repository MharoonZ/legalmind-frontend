export const LEGAL_API = `${(process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "")}/local-admin/legal/inspection`;

export type ExtractionWarning = { code: string; message: string };
export type PageSummary = {
  page_index: number; method: string; outcome: string; characters: number;
  warnings: ExtractionWarning[]; width_pt: number | null; height_pt: number | null;
  rotation_deg: number | null; ocr_confidence: number | null;
};
export type Extraction = {
  id: string; file_id: string; status: string; engine: string; engine_version: string;
  ocr_engine: string | null; ocr_languages: string | null; config_sha256: string;
  output_sha256: string | null; total: number; processed: number; failed: number;
  needs_review: number; with_text: number; missing_pages: number[]; extra_pages: number[];
  coverage_complete: boolean; human_review: string; pages: PageSummary[];
};
export type Document = {
  file_id: string; filename: string; titles: string[]; registered_page_count: number; sha256: string;
  jobs: { id: string; status: string; progress_done: number; progress_total: number | null; error: string | null }[];
  extractions: { id: string; status: string; created_at: string; engine: string; engine_version: string }[];
};
export type Block = {
  ordinal: number; kind: string; raw_text: string; text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number; space: string } | null;
  start: number | null; end: number | null; warnings: ExtractionWarning[];
};
export type PageDetail = PageSummary & {
  id: string; extraction_id: string; raw_text: string; normalized_text: string; text_sha256: string;
  blocks: Block[];
};

export async function inspectionRequest<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${LEGAL_API}${path}`, { cache: "no-store", signal });
  if (!response.ok) {
    if (response.status === 404) throw new Error("Record unavailable or local inspection disabled. Check the document and LEGAL_INGEST_ENABLED setting.");
    if (response.status === 403) throw new Error("This frontend origin is not allowed to inspect local PDFs.");
    throw new Error(`Could not load inspection data (HTTP ${response.status}). Try Refresh.`);
  }
  const value: unknown = await response.json();
  if (!value || typeof value !== "object") throw new Error("The inspection response was unreadable.");
  // Guard the collections used by the view; the backend owns the full schema.
  if (path.startsWith("/documents?") && !Array.isArray(value)) throw new Error("Invalid document list.");
  if (!Array.isArray(value)) {
    const item = value as Record<string, unknown>;
    const arrays = path.includes("/pages/") ? ["blocks", "warnings"]
      : path.startsWith("/extractions/") ? ["pages", "missing_pages", "extra_pages"] : ["jobs", "extractions", "titles"];
    if (!arrays.every((key) => Array.isArray(item[key]))) throw new Error("The inspection response is incomplete.");
  }
  return value as T;
}
