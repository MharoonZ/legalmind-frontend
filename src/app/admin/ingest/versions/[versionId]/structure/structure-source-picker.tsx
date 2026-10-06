"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Source = {
  file_id: string; filename: string; page_count: number; assignment_role: string;
  extraction_id: string | null; extraction_status: string;
};
type Revision = { id: string; revision_number: number; review_state: string; parser_version: string; job_status: string | null; provision_count: number | null; created_at: string };

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

export default function StructureSourcePicker({ versionId }: { versionId: string }) {
  const router = useRouter();
  const [sources, setSources] = useState<Source[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const base = `${API_BASE}/local-admin/legal/versions/${versionId}`;
    void Promise.all([
      fetch(`${base}/structure-sources`, { cache: "no-store" }),
      fetch(`${base}/revisions`, { cache: "no-store" }),
    ]).then(async ([sourceResponse, revisionResponse]) => {
      if (!sourceResponse.ok || !revisionResponse.ok) throw new Error("Could not load edition sources and drafts.");
      return [await sourceResponse.json() as Source[], await revisionResponse.json() as Revision[]] as const;
    }).then(([rows, drafts]) => {
        if (active) { setSources(rows); setRevisions(drafts); setSelected(rows.flatMap((row) => row.extraction_id ? [row.extraction_id] : [])); setLoading(false); }
      }).catch((cause: unknown) => { if (active) { setError(cause instanceof Error ? cause.message : "Could not load sources."); setLoading(false); } });
    return () => { active = false; };
  }, [versionId]);

  async function createDraft() {
    if (!selected.length) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/local-admin/legal/versions/${versionId}/revisions`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extraction_ids: selected }),
      });
      if (!response.ok) {
        const body: { detail?: string } = await response.json();
        throw new Error(body.detail || `Could not create draft (HTTP ${response.status}).`);
      }
      const draft: { revision_id: string } = await response.json();
      router.push(`/admin/ingest/revisions/${draft.revision_id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create draft.");
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/ingest" className="text-sm font-semibold text-teal-800 underline">Back to uploads</Link>
      <p className="mt-8 text-xs font-bold uppercase tracking-widest text-teal-700">Haroon / Draft legal structure</p>
      <h1 className="mt-2 text-3xl font-bold">Select the edition&apos;s source PDFs</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">Choose completed page extractions. Multiple PDFs may supply one legal edition. This queues a draft parse; it does not approve or publish legal text.</p>
      {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</p>}
      {loading ? <p role="status" className="mt-6">Loading assigned PDFs...</p> : <div className="mt-6 space-y-3">
        {sources.length === 0 && <p className="rounded-lg border bg-white p-4 text-sm">No PDFs are assigned to this edition.</p>}
        {sources.map((source) => <label key={source.file_id} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <input type="checkbox" checked={!!source.extraction_id && selected.includes(source.extraction_id)} disabled={!source.extraction_id || busy}
            onChange={(event) => setSelected((old) => event.target.checked
              ? [...old, source.extraction_id!] : old.filter((id) => id !== source.extraction_id))}
            className="mt-1 h-4 w-4 accent-teal-800" />
          <span><span className="block break-all font-semibold">{source.filename}</span><span className="mt-1 block text-xs text-slate-600">{source.page_count} pages / {source.assignment_role} / extraction {source.extraction_status}</span>
            <Link href={`/admin/ingest/${source.file_id}`} className="mt-2 inline-block text-xs font-semibold text-teal-800 underline">Inspect extracted pages</Link>
          </span>
        </label>)}
      </div>}
      <button type="button" onClick={() => void createDraft()} disabled={!selected.length || busy || loading}
        className="mt-6 rounded-lg bg-teal-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Queuing draft..." : "Build draft structure"}</button>
      {sources.some((item) => !item.extraction_id) && <p className="mt-3 text-xs text-amber-900">Some PDFs lack completed extractions. Leaving one out creates an incomplete draft and must be reviewed before approval.</p>}
      <section className="mt-10 rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Existing draft revisions</h2>{revisions.length === 0 ? <p className="mt-2 text-sm text-slate-500">No drafts yet.</p> : <ul className="mt-3 space-y-2">{revisions.map((draft) => <li key={draft.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm"><Link href={`/admin/ingest/revisions/${draft.id}`} className="font-semibold text-teal-800 underline">Revision {draft.revision_number}</Link><span className="ml-2 text-slate-600">{draft.review_state} / {draft.job_status ?? "no job"} / {draft.provision_count ?? 0} provisions</span></li>)}</ul>}</section>
    </div>
  </main>;
}
