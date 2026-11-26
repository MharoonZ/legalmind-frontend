"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {ThemeToggle} from "@/components/platform/theme";
import {
  API_BASE_URL, AskError, FOLLOW_UP_SEPARATOR, MAX_QUESTION_LENGTH, askBackend,
  lawChoices, resolvedQuestion, safeSourceUrl, validateQuestion,
  type AskPayload, type AskResponse, type Citation,
} from "@/lib/ask";

const examples = [
  { name: "Read a section", question: "What does Section 19 of the Consumer Protection Act say?", icon: "01" },
  { name: "Use your own words", question: "The shopkeeper refused to give me proof of purchase.", icon: "02" },
  { name: "Check missing evidence", question: "What does Section 9999 of the Consumer Protection Act say?", icon: "03" },
  { name: "Try an unclear reference", question: "What does Section 19 say?", icon: "04" },
];

const statuses: Record<AskResponse["status"], { title: string; description: string; tone: string }> = {
  answered: { title: "Answer returned", description: "Read the source text and check the evidence below.", tone: "green" },
  partial: { title: "Only part of the answer", description: "The available evidence does not establish a complete answer.", tone: "amber" },
  clarification_needed: { title: "More information needed", description: "The backend needs a detail before it can continue.", tone: "blue" },
  insufficient_evidence: { title: "Not enough evidence", description: "The available PDFs could not establish an answer to this question.", tone: "amber" },
  service_unavailable: { title: "Backend unavailable", description: "This is a service problem. It does not mean the law has no answer.", tone: "red" },
};

function BookIcon({ small = false }: { small?: boolean }) {
  return <svg width={small ? 21 : 28} height={small ? 21 : 28} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 5.5C9 3.8 5.5 3.6 3 4.5v14c3-1 6.5-.8 9 1 2.5-1.8 6-2 9-1v-14c-2.5-.9-6-.7-9 1Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 5.5v14M6 8h3M6 11h3m6-3h3m-3 3h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>;
}

function EvidenceCard({ citation, index, active, onSelect }: { citation: Citation; index: number; active: boolean; onSelect: () => void }) {
  const link = safeSourceUrl(citation.source_url);
  return <article className={`evidence-card ${active ? "is-open" : ""}`}>
    <button type="button" className="evidence-toggle" onClick={onSelect} aria-expanded={active} aria-controls={`evidence-${index}`}>
      <span className="evidence-number">{String(index + 1).padStart(2, "0")}</span>
      <span className="evidence-title"><strong>{citation.law}</strong><span>{citation.kind} {citation.label || ""} <span aria-hidden="true">·</span> PDF page {citation.page_index}</span></span>
      <span className="expand-mark" aria-hidden="true">{active ? "−" : "+"}</span>
    </button>
    {active && <div className="evidence-content" id={`evidence-${index}`}>
      <p className="tiny-label">Returned quotation</p>
      <blockquote>{citation.quote}</blockquote>
      <dl className="source-facts">
        <div><dt>Source file</dt><dd>{citation.filename}</dd></div>
        <div><dt>PDF page</dt><dd>{citation.page_index}</dd></div>
        <div><dt>Edition / jurisdiction</dt><dd>{citation.edition} / {citation.jurisdiction}</dd></div>
        <div><dt>Evidence ID</dt><dd className="mono">{citation.evidence_id}</dd></div>
        {citation.reference_path && <div><dt>Source reference</dt><dd className="mono">{citation.reference_path}</dd></div>}
      </dl>
      {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="source-link">Open supplied source link <span aria-hidden="true">↗</span></a>
        : <p className="source-note">The backend did not supply a source link. Use the filename and PDF page to check your original document.</p>}
    </div>}
  </article>;
}

export default function QuestionTester() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResponse | null>(null);
  const [lastRequest, setLastRequest] = useState<AskPayload | null>(null);
  const [followUp, setFollowUp] = useState<AskPayload["context"]>();
  const [history, setHistory] = useState<NonNullable<AskPayload["history"]>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [connection, setConnection] = useState<"checking" | "reachable" | "unreachable">("checking");
  const [copied, setCopied] = useState(false);
  const request = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const answerHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch(`${API_BASE_URL}/openapi.json`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const schema = await response.json();
        setConnection(response.ok && schema.paths?.["/ask"]?.post ? "reachable" : "unreachable");
      }).catch(() => setConnection("unreachable")).finally(() => clearTimeout(timer));
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  async function submit(payload: AskPayload) {
    if (loading) return;
    const cleaned = { ...payload, question: payload.question.trim(), history: payload.history ?? history };
    const problem = validateQuestion(cleaned);
    if (problem) { setError(problem); textarea.current?.focus(); return; }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const current = ++sequence.current;
    const started = performance.now();
    setElapsed(0); setLoading(true); setError(null); setNotice(null); setResult(null); setDuration(null);
    setCopied(false); setSelectedCitation(null); setLastRequest(cleaned);
    try {
      const body = await askBackend({ ...cleaned,
        history: cleaned.context || !cleaned.history.length ? undefined : cleaned.history,
      }, controller.signal);
      if (current !== sequence.current || controller.signal.aborted) return;
      setResult(body); setConnection("reachable");
      if (body.status !== "service_unavailable") {
        const turns: NonNullable<AskPayload["history"]> = [
          ...cleaned.history,
          { role: "user", content: cleaned.question },
          { role: "assistant", content: body.answer.slice(0, 4000) },
        ];
        if (turns.length > 6) turns.splice(0, turns.length - 6);
        while (turns.reduce((size, turn) => size + Array.from(turn.content).length, 0) > 12000) turns.shift();
        setHistory(turns);
      }
      setDuration((performance.now() - started) / 1000);
      if (cleaned.context?.previous_query) {
        setFollowUp({ ...cleaned.context, ...(cleaned.law ? { law: cleaned.law } : {}) });
      }
      requestAnimationFrame(() => answerHeading.current?.focus({ preventScroll: true }));
    } catch (failure) {
      if (current !== sequence.current || controller.signal.aborted) return;
      setError(failure instanceof AskError ? failure.message : "The request could not be completed. Please try again.");
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Rechecking the same question retains a law the user explicitly selected.
    // Factual follow-ups keep their earlier query until New question is chosen.
    const selection = !followUp && lastRequest?.question === question.trim()
      ? { law: lastRequest.law, context: lastRequest.context } : {};
    void submit({ question, ...selection, ...(followUp ? { context: followUp } : {}) });
  }

  function cancel() {
    sequence.current += 1; request.current?.abort(); setLoading(false);
    setNotice("Request cancelled in this browser. The backend may still finish processing it.");
  }

  function newQuestion() {
    if (loading) return;
    setQuestion(""); setFollowUp(undefined); setResult(null); setLastRequest(null); setHistory([]);
    setSelectedCitation(null); setError(null); setNotice(null); setDuration(null);
    textarea.current?.focus();
  }

  function answerFollowUp() {
    if (!lastRequest) return;
    setFollowUp({ ...lastRequest.context, previous_query: resolvedQuestion(lastRequest),
      ...(lastRequest.law ? { law: lastRequest.law } : {}) });
    setQuestion(""); setError(null); textarea.current?.focus();
    textarea.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function copyResponse() {
    try { await navigator.clipboard.writeText(JSON.stringify(result, null, 2)); setCopied(true); }
    catch { setNotice("Copy is unavailable in this browser. You can select the JSON in Response details below."); }
  }

  const status = result ? statuses[result.status] : null;
  const choices = result ? lawChoices(result) : [];
  const remaining = MAX_QUESTION_LENGTH - (followUp?.previous_query
    ? Array.from(followUp.previous_query + FOLLOW_UP_SEPARATOR).length : 0);

  return <>
    <a className="skip-link" href="#question">Skip to question</a>
    <header className="site-header"><div className="header-inner">
      <Link href="/" className="brand" aria-label="LegalMind home"><span className="brand-icon"><BookIcon small /></span>LegalMind<span className="brand-dot">.</span></Link>
      <span className="workspace-label">Question & evidence workspace</span>
      <span className="local-label"><span className="status-dot" />Local testing</span><ThemeToggle />
    </div></header>
    <main className="page-shell">
      <section className="intro" aria-labelledby="page-title">
        <div><p className="eyebrow"><span />FROM QUESTION TO SOURCE</p>
          <h1 id="page-title">Ask a question.<br /><em>Check the evidence.</em></h1>
          <p className="intro-description">A clearer way to test your LegalMind backend. Read the answer, open its citations, and compare them with your original PDF.</p>
        </div>
        <aside className="review-note"><span className="note-icon" aria-hidden="true">i</span><div><strong>A citation is a place to start.</strong><p>AI can be wrong. Check the returned words, section, and page before relying on an answer. This is not legal advice.</p></div></aside>
      </section>

      <div className="workspace-grid">
        <div className="question-column">
          <section className="panel question-panel" aria-labelledby="question-heading">
            <div className="panel-topline"><span className="step-label">01 / ASK</span><button type="button" className="text-button" disabled={loading} onClick={newQuestion}>New question <span aria-hidden="true">↗</span></button></div>
            <h2 id="question-heading">What would you like to check?</h2>
            <p className="panel-description">Name the Act and section if you know them, or ask in your own words.</p>
            <form onSubmit={onSubmit} noValidate>
              {followUp && <div className="follow-up-banner"><strong>Adding a detail to your earlier question</strong><p>{result?.clarification_question || followUp.previous_query}</p><button type="button" className="text-button" onClick={newQuestion}>Start a new question instead</button></div>}
              <label htmlFor="question">{followUp ? "Your follow-up detail" : "Your question"}</label>
              <textarea ref={textarea} id="question" value={question} onChange={(event) => { setQuestion(event.target.value); setError(null); }} readOnly={loading} aria-describedby={`question-help${error ? " form-error" : ""}`} aria-invalid={Boolean(error)} placeholder="For example, what does Section 19 of the Consumer Protection Act say?" rows={5} />
              <div className="input-meta" id="question-help"><span>{followUp ? `Up to ${Math.max(0, remaining).toLocaleString()} characters for this detail` : "1–4,000 characters"}</span><span className={Array.from(question).length > remaining ? "over-limit" : ""}>{Array.from(question).length.toLocaleString()} / {Math.max(0, remaining).toLocaleString()}</span></div>
              {error && <div className="form-error" id="form-error" role="alert" aria-label="Question request error">{error}</div>}
              {notice && <p className="notice" role="status">{notice}</p>}
              <div className="submit-row"><button type="submit" className="primary-button" disabled={loading}>{loading ? <><span className="spinner" />Checking evidence…</> : <>Ask LegalMind <span aria-hidden="true">→</span></>}</button>
                {loading ? <button type="button" className="text-button" onClick={cancel}>Cancel request</button> : <span className="private-note">Sent to your local backend</span>}
              </div>
              {loading && <div className="loading-note" role="status"><strong>Retrieving and checking source text · {elapsed}s</strong><span>The first question can take a few minutes while local models load.</span></div>}
            </form>
            <div className="examples"><p className="tiny-label">Not sure where to start? Try a question</p><div className="example-grid">{examples.map((item) => <button type="button" key={item.icon} disabled={loading} onClick={() => { newQuestion(); setQuestion(item.question); }}><span>{item.icon}</span>{item.name}<span className="example-arrow" aria-hidden="true">↗</span></button>)}</div><p className="example-note">Examples fill the box. Press Ask to send a real request.</p></div>
          </section>

          <section className="panel answer-panel" aria-labelledby="answer-heading" aria-busy={loading}>
            <div className="panel-topline"><span className="step-label">02 / READ</span>{duration !== null && <span className="duration">Returned in {duration.toFixed(1)}s</span>}</div>
            <h2 id="answer-heading" ref={answerHeading} tabIndex={-1}>The answer</h2>
            {!result && <div className="answer-empty"><span className="empty-rule" /><p>{loading ? "Your question is being checked." : "Your answer will appear here."}</p><span>{loading ? "The answer and evidence will appear together when the backend responds." : "You’ll see whether the backend found support, needs a detail, or could not answer."}</span></div>}
            {result && status && <>
              <div className={`outcome ${status.tone}`}><span className="outcome-dot" /><div><h3>{status.title}</h3><p>{status.description}</p></div></div>
              <p className="asked-question"><span>YOU ASKED</span>{result.question}</p>
              <div className="answer-text">{result.answer}</div>
              {result.claims.length > 0 && <div className="claim-links"><p className="tiny-label">Inspect the evidence for each returned claim</p>{result.claims.map((claim, index) => <div key={`${claim.evidence_id}-${index}`}><span>Claim {index + 1}</span>{claim.citation_indexes.map((citationIndex) => <button type="button" key={citationIndex} onClick={() => { setSelectedCitation(citationIndex); requestAnimationFrame(() => document.getElementById(`evidence-${citationIndex}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" })); }}>Citation {citationIndex + 1} <span aria-hidden="true">↗</span></button>)}</div>)}</div>}
              {result.missing_support && <div className="information-gap"><strong>{result.status === "clarification_needed" ? "What is needed" : "What is missing"}</strong><p>{result.missing_support}</p></div>}
              {result.status === "clarification_needed" && <div className="clarification-box"><h3>{result.clarification_question || "Please clarify your question."}</h3>{choices.length > 0 ? <div className="law-options">{choices.map((choice) => <button key={choice.id} type="button" disabled={loading} onClick={() => { if (lastRequest) void submit({ ...lastRequest, law: choice.title, context: { ...lastRequest.context, instrument_id: choice.id } }); }}>{choice.title}<span aria-hidden="true">→</span></button>)}</div> : <button type="button" className="secondary-button" disabled={loading} onClick={answerFollowUp}>Add the missing detail <span aria-hidden="true">→</span></button>}</div>}
              {result.limitations.length > 0 && <div className="limitations"><p className="tiny-label">Keep in mind</p><ul>{result.limitations.map((note, index) => <li key={index}>{note}</li>)}</ul></div>}
              <details className="response-details"><summary>Response details</summary><dl><div><dt>Backend status</dt><dd>{result.status}</dd></div><div><dt>Publication ID</dt><dd>{result.publication_id || "Not supplied"}</dd></div></dl><button type="button" className="text-button" onClick={() => void copyResponse()}>{copied ? "Copied JSON" : "Copy response JSON"}</button><pre>{JSON.stringify(result, null, 2)}</pre></details>
            </>}
          </section>
        </div>

        <aside className="evidence-column" aria-labelledby="evidence-heading">
          <section className="panel evidence-panel"><div className="panel-topline"><span className="step-label">03 / VERIFY</span><span className="count-badge">{result?.citations.length || 0} citations</span></div>
            <h2 id="evidence-heading">Follow the evidence.</h2><p className="panel-description">Click a citation to inspect the text and where it came from.</p>
            {result && result.citations.length > 0 ? <div className="evidence-list">{result.citations.map((citation, index) => <EvidenceCard key={`${citation.source_span_id}-${index}`} citation={citation} index={index} active={selectedCitation === index} onSelect={() => setSelectedCitation(selectedCitation === index ? null : index)} />)}</div> : <div className="evidence-empty"><span className="empty-book"><BookIcon /></span><h3>{result ? "No citations returned" : "A source behind the answer"}</h3><p>{result ? "There is no returned quotation to verify for this response. Check its status and missing information." : "Returned quotations, section labels, PDF pages, and evidence IDs will appear here."}</p></div>}
            <div className="verification-guide"><p className="tiny-label">A quick manual check</p><ol><li><span>1</span>Open your original PDF.</li><li><span>2</span>Go to the returned PDF page.</li><li><span>3</span>Compare the quotation and its conditions.</li></ol><p>Matching words alone does not establish that the rule applies to your situation.</p></div>
          </section>
          <div className="connection-card"><span className={`connection-dot ${connection}`} /><div><strong>{connection === "checking" ? "Checking backend…" : connection === "reachable" ? "Backend reachable" : "Backend not reachable"}</strong><p>{API_BASE_URL}</p><span>{connection === "reachable" ? "API reachable; model and database readiness are checked when you ask." : "Start this project’s backend on port 8000, then reload this page."}</span></div></div>
        </aside>
      </div>
      <footer className="site-footer"><span>LegalMind <span aria-hidden="true">/</span> Local answer testing</span><span>One question. Visible evidence. A careful review.</span></footer>
    </main>
  </>;
}
