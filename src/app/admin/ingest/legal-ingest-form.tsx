"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";

type LegalUpload = {
  jurisdiction_id: string;
  instrument_id: string;
  legal_version_id: string;
  file_id: string;
  job_id: string;
  canonical_title: string;
  edition_key: string;
  original_filename: string;
  sha256: string;
  page_count: number;
  job_status: string;
  already_registered: boolean;
  created_at: string;
  latest_revision_id: string | null;
  latest_revision_number: number | null;
  latest_revision_review_state: string | null;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const ENDPOINT = `${API_BASE}/local-admin/legal/uploads`;

function isUpload(value: unknown): value is LegalUpload {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return ["file_id", "job_id", "canonical_title", "edition_key", "original_filename", "sha256", "job_status"]
    .every((key) => typeof row[key] === "string") && Number.isInteger(row.page_count);
}

async function responseError(response: Response): Promise<string> {
  if (response.status === 404) return "Local ingestion is disabled. Start the backend on 127.0.0.1 and set LEGAL_INGEST_ENABLED=true.";
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body) {
      const detail = (body as { detail: unknown }).detail;
      if (typeof detail === "string") return detail;
      if (Array.isArray(detail)) return detail.map((item) => item?.msg || "Invalid field").join("; ");
    }
  } catch { /* Use the fallback below. */ }
  return `The upload could not be completed (HTTP ${response.status}).`;
}

async function fetchUploads(offset = 0): Promise<LegalUpload[]> {
  const response = await fetch(offset ? `${ENDPOINT}?offset=${offset}` : ENDPOINT, { cache: "no-store" });
  if (!response.ok) throw new Error(await responseError(response));
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isUpload)) throw new Error("The upload list response was invalid.");
  return data;
}

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold text-slate-800">{children}</label>;
}

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-100";

export default function LegalIngestForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LegalUpload | null>(null);
  const [recent, setRecent] = useState<LegalUpload[]>([]);
  const [listError, setListError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const pending = useRef(false);

  async function refresh() {
    try {
      const uploads = await fetchUploads();
      setRecent(uploads);
      setHasMore(uploads.length === 25);
      setListError("");
    } catch (cause) {
      setListError(cause instanceof Error ? cause.message : "Could not load recent uploads.");
    }
  }

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await fetchUploads(recent.length);
      setRecent((current) => [...current, ...next]);
      setHasMore(next.length === 25);
      setListError("");
    } catch (cause) {
      setListError(cause instanceof Error ? cause.message : "Could not load more documents.");
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    let active = true;
    void fetchUploads().then((uploads) => {
      if (active) { setRecent(uploads); setHasMore(uploads.length === 25); setListError(""); }
    }).catch((cause: unknown) => {
      if (active) setListError(cause instanceof Error ? cause.message : "Could not load recent uploads.");
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    setError("");
    setResult(null);
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose a PDF file before uploading.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a .pdf file.");
      return;
    }
    for (const key of ["publication_date", "effective_from", "effective_to", "date_source", "publisher", "source_url"]) {
      if (data.get(key) === "") data.delete(key);
    }
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch(ENDPOINT, { method: "POST", body: data });
      if (!response.ok) throw new Error(await responseError(response));
      const payload: unknown = await response.json();
      if (!isUpload(payload)) throw new Error("The backend returned an incomplete upload record.");
      setResult(payload);
      form.reset();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The upload failed. Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <div><p className="text-lg font-bold">LegalMind<span className="text-teal-700">.</span></p><p className="text-xs text-slate-500">Local corpus administration</p></div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Local only · No login</span>
      </div>
    </header>

    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <section aria-label="Review saved documents" className="mb-8 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Start here</p><h2 className="mt-1 text-xl font-bold">Review saved documents</h2><p className="mt-1 text-sm text-slate-600">Compare each original PDF page with the text and legal sections saved in the database.</p></div><div className="flex items-center gap-3"><a href="#upload-pdf" className="text-xs font-semibold text-teal-800 underline">Upload another PDF</a><button type="button" onClick={() => void refresh()} className="rounded-lg border border-teal-300 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50">Refresh list</button></div></div>
        {listError && <p role="status" className="mt-4 text-sm text-amber-900">{listError}</p>}
        {!listError && recent.length === 0 && <p className="mt-4 text-sm text-slate-500">No legal PDFs registered yet. Use the upload form below to add one.</p>}
        <ul className="mt-4 grid max-h-[38rem] gap-3 overflow-y-auto pr-1 md:grid-cols-2">{recent.map((item) => <li key={`${item.file_id}-${item.legal_version_id}`} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><p className="break-words font-bold">{item.canonical_title}</p><span className={`rounded-full border px-2 py-1 text-xs font-semibold ${item.latest_revision_review_state === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{item.latest_revision_review_state === "approved" ? "Approved for Phase B" : item.latest_revision_review_state ? `Revision ${item.latest_revision_number}: ${item.latest_revision_review_state}` : "No revision yet"}</span></div><p className="mt-1 break-words text-xs text-slate-600">{item.original_filename} · {item.page_count} pages · extraction {item.job_status}</p><div className="mt-4 flex flex-wrap items-center gap-3"><Link href={`/admin/ingest/versions/${item.legal_version_id}/review?file=${item.file_id}`} className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700">Review &amp; approve</Link><Link href={`/admin/ingest/${item.file_id}`} className="text-xs font-semibold text-teal-800 underline">Page extraction</Link><Link href={`/admin/ingest/versions/${item.legal_version_id}/structure`} className="text-xs font-semibold text-teal-800 underline">Build draft</Link></div></li>)}</ul>
        {hasMore && <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="mt-4 rounded-lg border border-teal-300 px-4 py-2 text-sm font-semibold text-teal-800 disabled:opacity-60">{loadingMore ? "Loading…" : "Load more documents"}</button>}
      </section>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">Phase A · Source registration</p>
          <h1 id="upload-pdf" className="mt-2 scroll-mt-6 text-3xl font-bold tracking-tight sm:text-4xl">Upload a legal PDF</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Register the legal identity and edition, preserve the original PDF, and queue extraction. This form works for one file now and can be repeated for any number of PDFs.</p>

          <form onSubmit={submit} className="mt-8 space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <fieldset disabled={busy} className="space-y-6">
              <section>
                <h2 className="text-base font-bold">1. Legal identity</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">Use the same citation key and edition key when adding another PDF for this law.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div><Label htmlFor="jurisdiction_code">Jurisdiction code</Label><input className={inputClass} id="jurisdiction_code" name="jurisdiction_code" maxLength={50} defaultValue="PK-PB" required /></div>
                  <div><Label htmlFor="jurisdiction_name">Jurisdiction name</Label><input className={inputClass} id="jurisdiction_name" name="jurisdiction_name" maxLength={200} defaultValue="Punjab, Pakistan" required /></div>
                  <div><Label htmlFor="category_slug">Category slug</Label><input className={inputClass} id="category_slug" name="category_slug" maxLength={100} defaultValue="criminal-law" required /></div>
                  <div><Label htmlFor="category_name">Category name</Label><input className={inputClass} id="category_name" name="category_name" maxLength={200} defaultValue="Criminal Law" required /></div>
                  <div><Label htmlFor="instrument_type">Document type</Label><select className={inputClass} id="instrument_type" name="instrument_type" defaultValue="act"><option value="act">Act</option><option value="rule">Rules</option><option value="ordinance">Ordinance</option></select></div>
                  <div><Label htmlFor="citation_key">Citation key</Label><input className={inputClass} id="citation_key" name="citation_key" maxLength={160} pattern="[a-z0-9][a-z0-9-]*" placeholder="example-act-2020" required /></div>
                  <div className="sm:col-span-2"><Label htmlFor="canonical_title">Official title</Label><input className={inputClass} id="canonical_title" name="canonical_title" maxLength={500} placeholder="The Official Act Title" required /></div>
                  <div><Label htmlFor="edition_key">Edition key</Label><input className={inputClass} id="edition_key" name="edition_key" maxLength={160} placeholder="official-pdf-2026-10-05" required /></div>
                  <div><Label htmlFor="assignment_role">PDF role</Label><select className={inputClass} id="assignment_role" name="assignment_role" defaultValue="primary"><option value="primary">Primary text</option><option value="supplement">Supplement</option><option value="amendment">Amendment</option></select></div>
                </div>
              </section>

              <section className="border-t border-slate-100 pt-6">
                <h2 className="text-base font-bold">2. Source details</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">Dates are optional and remain unverified until source review. Do not guess an effective date.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div><Label htmlFor="publication_date">Publication date</Label><input className={inputClass} id="publication_date" name="publication_date" type="date" /></div>
                  <div><Label htmlFor="effective_from">Effective from</Label><input className={inputClass} id="effective_from" name="effective_from" type="date" /></div>
                  <div><Label htmlFor="effective_to">Effective to</Label><input className={inputClass} id="effective_to" name="effective_to" type="date" /></div>
                  <div><Label htmlFor="date_source">Date source</Label><input className={inputClass} id="date_source" name="date_source" maxLength={1000} placeholder="Gazette or official note" /></div>
                  <div><Label htmlFor="publisher">Publisher</Label><input className={inputClass} id="publisher" name="publisher" maxLength={200} placeholder="Punjab Laws" /></div>
                  <div><Label htmlFor="source_url">Official source URL</Label><input className={inputClass} id="source_url" name="source_url" type="url" maxLength={2000} placeholder="https://…" /></div>
                </div>
              </section>

              <section className="border-t border-slate-100 pt-6">
                <h2 className="text-base font-bold">3. Original PDF</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">Select a local file. Scanned pages are allowed; OCR is a later processing step. Default backend limits: 100 MB and 2,000 pages.</p>
                <div className="mt-4"><Label htmlFor="file">PDF file</Label><input className={inputClass} id="file" name="file" type="file" accept=".pdf,application/pdf" /></div>
              </section>

              <button type="submit" className="rounded-lg bg-teal-800 px-6 py-3 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-60">{busy ? "Registering PDF…" : "Upload and register PDF"}</button>
            </fieldset>
            {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</p>}
          </form>

          {result && <section aria-live="polite" className="mt-6 rounded-2xl border border-teal-200 bg-teal-50 p-5 sm:p-6">
            <h2 className="font-bold text-teal-950">{result.already_registered ? "PDF already registered" : "PDF registered successfully"}</h2>
            <p className="mt-2 text-sm text-teal-900">{result.canonical_title} · {result.edition_key} · {result.page_count} pages</p>
            <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-[7rem_1fr]"><dt className="font-semibold">File ID</dt><dd className="break-all font-mono">{result.file_id}</dd><dt className="font-semibold">Job ID</dt><dd className="break-all font-mono">{result.job_id}</dd><dt className="font-semibold">Job status</dt><dd>{result.job_status}</dd><dt className="font-semibold">SHA-256</dt><dd className="break-all font-mono">{result.sha256}</dd></dl>
            <p className="mt-4 text-xs text-teal-950">The page worker processes queued PDFs separately. Open the inspector to compare each original page with its extracted result.</p>
            <Link href={`/admin/ingest/${result.file_id}`} className="mt-3 inline-block text-sm font-bold text-teal-800 underline">Inspect pages →</Link>
            <Link href={`/admin/ingest/versions/${result.legal_version_id}/structure`} className="ml-4 mt-3 inline-block text-sm font-bold text-teal-800 underline">Build draft structure →</Link>
          </section>}
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold">What happens next</h2>
            <ol className="mt-4 space-y-4 text-sm text-slate-600">
              <li><span className="font-bold text-slate-900">1. Register.</span> Save the PDF, identity, edition, and queued job.</li>
              <li><span className="font-bold text-slate-900">2. Extract.</span> Account for every page and OCR scanned pages.</li>
              <li><span className="font-bold text-slate-900">3. Review.</span> Inspect pages, legal structure, and source spans before approval.</li>
            </ol>
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-amber-900">After extraction, review the saved structure and use its Phase B approval panel. Chunking, embeddings, and search publication are not yet implemented.</p>
          </section>
        </aside>
      </div>
    </main>
  </div>;
}
