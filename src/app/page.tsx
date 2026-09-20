"use client";

import { useRef, useState, type FormEvent } from "react";
import { askQuestion, type AskResponse } from "@/lib/ask";

export default function Home() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AskResponse | null>(null);
  const [submittedQuestion, setSubmittedQuestion] = useState("");
  const pending = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const trimmed = question.trim();
    setResult(null);
    setError("");
    if ([...trimmed].length < 3 || [...trimmed].length > 500) {
      setError("Enter a question between 3 and 500 characters.");
      input.current?.focus();
      return;
    }
    if (!/[\p{L}\p{N}]/u.test(trimmed)) {
      setError("Include letters or numbers in your question.");
      input.current?.focus();
      return;
    }
    pending.current = true;
    setLoading(true);
    setSubmittedQuestion(trimmed);
    try { setResult(await askQuestion(trimmed)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again."); }
    finally { pending.current = false; setLoading(false); }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-5">
          <span className="text-xl font-bold tracking-tight">LegalMind<span className="text-emerald-700">.</span></span>
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">AI question & answer</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10 sm:py-16">
        <p className="mb-3 text-xs font-bold tracking-[0.18em] text-emerald-800 uppercase">Contract Act, 1872 · Sections 1–30</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Ask. Read. Check the evidence.</h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-stone-600">Ask a question about the Contract Act and inspect the passage returned with the answer.</p>

        <aside className="mt-7 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950">
          <strong>Check the evidence.</strong> AI answers can be incorrect. Read the returned quotations and check the source before relying on an answer. This is not legal advice.
        </aside>

        <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="question-label">
          <form onSubmit={submit} noValidate>
            <label id="question-label" htmlFor="question" className="block font-semibold">Your question</label>
            <textarea ref={input} id="question" name="question" value={question} onChange={(event) => setQuestion(event.target.value)} disabled={loading} rows={4} aria-describedby="question-help question-count" placeholder="What makes an agreement a contract?" className="mt-3 block w-full resize-y rounded-xl border border-stone-300 bg-stone-50 p-4 text-base leading-7 placeholder:text-stone-500 disabled:opacity-60" />
            <div className="mt-2 flex justify-between gap-4 text-xs text-stone-500">
              <p id="question-help">Use 3–500 characters.</p>
              <p id="question-count">{[...question.trim()].length} / 500</p>
            </div>
            <button type="submit" disabled={loading} className="mt-5 rounded-lg bg-emerald-900 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60">{loading ? "Asking…" : "Ask"}</button>
          </form>
          {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">{error}</p>}
        </section>

        <section aria-labelledby="answer-heading" aria-busy={loading} className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
          <h2 id="answer-heading" className="text-lg font-semibold">Answer</h2>
          <div role="status" aria-live="polite" aria-atomic="true">
            {loading && <p className="mt-4 text-sm text-stone-600">Waiting for LegalMind’s response…</p>}
            {!loading && !result && <p className="mt-4 text-sm leading-6 text-stone-500">{error ? "No answer to show. Resolve the message above and try again." : "Your answer and any returned citation will appear here."}</p>}
            {result && <>
              <p className="mt-4 break-words text-xs leading-5 text-stone-500">Asked: {submittedQuestion}</p>
              <p className="mt-4 text-xs font-bold tracking-wide text-emerald-800 uppercase">{result.supported ? "Answer with evidence" : "Answer not supported"}</p>
              <p className="mt-3 whitespace-pre-wrap break-words leading-7">{result.answer}</p>
              {!result.supported && <p className="mt-4 text-sm leading-6 text-stone-500">No supporting evidence was returned. Try a question within sections 1–30 of the Contract Act, 1872.</p>}
            </>}
          </div>
          {result?.supported && (result.citations ?? [result]).map((citation, index) => <details key={`${citation.evidence_id}-${index}`} className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <summary className="text-sm font-semibold leading-6 text-emerald-950">Section {citation.section} · Page {citation.page} — View evidence</summary>
            <div className="mt-4 border-t border-emerald-200 pt-4">
              <h3 className="text-xs font-bold tracking-wide text-stone-500 uppercase">Returned quotation</h3>
              <blockquote className="mt-3 whitespace-pre-wrap break-words border-l-2 border-emerald-700 pl-4 text-base leading-7">{citation.quote}</blockquote>
              <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-stone-500">Section</dt><dd>{citation.section}</dd>
                <dt className="text-stone-500">Page</dt><dd>{citation.page}</dd>
                <dt className="text-stone-500">Evidence ID</dt><dd className="break-all font-mono text-xs leading-5">{citation.evidence_id}</dd>
                {"section_title" in citation && <><dt className="text-stone-500">Title</dt><dd className="break-words">{citation.section_title}</dd><dt className="text-stone-500">Law</dt><dd>{citation.law_name}</dd><dt className="text-stone-500">Jurisdiction</dt><dd>{citation.jurisdiction}</dd></>}
              </dl>
            </div>
          </details>)}
        </section>
        <footer className="mt-8 text-center text-xs leading-6 text-stone-500">LegalMind AI · Sprint 1 question and evidence prototype</footer>
      </main>
    </div>
  );
}
