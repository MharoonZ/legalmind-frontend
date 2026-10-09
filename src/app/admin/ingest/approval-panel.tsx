"use client";

import { useEffect, useState } from "react";

type Finding = { code: string; severity: string; message: string };
type ApprovalCheck = {
  revision_id: string;
  review_state: string;
  revision_number: number;
  content_sha256: string | null;
  can_approve: boolean;
  hard_blockers: string[];
  error_count: number;
  warning_count: number;
  findings: Finding[];
  page_review: { filename: string; page_index: number; outcome: string; decision: string | null }[];
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body && typeof body.detail === "string") {
      return body.detail;
    }
  } catch { /* Fall through to status. */ }
  return `Approval request failed (HTTP ${response.status}).`;
}

export default function ApprovalPanel({ revisionId, reviewState, onApproved }: {
  revisionId: string;
  reviewState: string;
  onApproved?: () => void;
}) {
  const [check, setCheck] = useState<ApprovalCheck | null>(null);
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch(`${API_BASE}/local-admin/legal/revisions/${revisionId}/approval-check`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await errorMessage(response));
        return response.json() as Promise<ApprovalCheck>;
      })
      .then((result) => { if (active) setCheck(result); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not check approval."); });
    return () => { active = false; };
  }, [revisionId, reviewState]);

  async function approve() {
    if (!check?.content_sha256 || !check.can_approve || reason.trim().length < 10) return;
    if ((check.findings.length || check.page_review.length) && !acknowledged) return;
    if (!window.confirm("Approve this saved revision for Phase B indexing? This records a local review decision; it does not certify legal accuracy or current applicability.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/local-admin/legal/revisions/${revisionId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_content_sha256: check.content_sha256,
          reason: reason.trim(),
          acknowledge_findings: acknowledged,
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      setCheck({ ...check, review_state: "approved" });
      onApproved?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not approve revision.");
    } finally {
      setBusy(false);
    }
  }

  return <section aria-label="Phase B approval" className="mt-5 rounded-xl border border-teal-200 bg-white p-4 sm:p-5">
    <h2 className="text-lg font-bold">Phase B approval</h2>
    <p className="mt-1 text-sm text-slate-600">Approve the latest saved revision for chunking and embeddings. The decision and any unresolved findings are recorded; approval is not a claim that the law is currently applicable.</p>
    {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {!check && !error && <p role="status" className="mt-3 text-sm">Checking saved revision…</p>}
    {check && <>
      <p className={`mt-3 rounded-lg border p-3 text-sm font-semibold ${check.review_state === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
        Revision {check.revision_number}: {check.review_state === "approved" ? "Approved for Phase B" : "Not yet approved"}
      </p>
      <p className="mt-3 text-sm">Saved audit: <strong>{check.error_count} errors</strong>, <strong>{check.warning_count} warnings</strong>; <strong>{check.page_review.length} pages</strong> still marked for review.</p>
      {check.review_state === "approved" && (check.findings.length > 0 || check.page_review.length > 0) && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Approved with recorded exceptions. These findings still need correction or visual review; indexing eligibility does not certify the legal text.</p>}
      {check.review_state !== "approved" && <>
        {check.hard_blockers.length > 0 && <div role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900"><strong>Cannot approve this revision:</strong><ul className="mt-2 list-inside list-disc">{check.hard_blockers.map((item) => <li key={item}>{item}</li>)}</ul></div>}
        {check.hard_blockers.length === 0 && <>
          {(check.findings.length > 0 || check.page_review.length > 0) && <label className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="mt-1" /><span>I have reviewed the displayed audit/page exceptions and want this revision available to Phase B despite them. These exceptions remain recorded for follow-up.</span></label>}
          <label className="mt-4 block text-sm font-semibold">Approval reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={10} maxLength={2000} rows={3} placeholder="Why is this revision ready for Phase B?" className="mt-2 block w-full rounded-lg border border-slate-300 p-3 font-normal" /></label>
          <button type="button" onClick={() => void approve()} disabled={busy || reason.trim().length < 10 || ((check.findings.length > 0 || check.page_review.length > 0) && !acknowledged)} className="mt-3 rounded-lg bg-teal-800 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Approving…" : "Approve for Phase B"}</button>
        </>}
      </>}
    </>}
  </section>;
}
