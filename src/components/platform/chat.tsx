"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type Chat, type ChatMessage } from "@/lib/platform";
import { safeSourceUrl, type AskResponse } from "@/lib/ask";
import { useSession } from "./session";
import { More, State, useData } from "./ui";

function Answer({ result }: { result: AskResponse }) {
  return (
    <div className="lm-answer">
      <div className="lm-answer-text" dir="auto">
        {result.answer}
      </div>
      {result.missing_support && (
        <p className="lm-note">{result.missing_support}</p>
      )}
      {result.citations.length > 0 && (
        <div className="lm-sources">
          {result.citations.map((c, i) => (
            <details key={i}>
              <summary>
                [{i + 1}] {c.law} · {c.kind} {c.label} · PDF page {c.page_index}
              </summary>
              <blockquote dir="auto">{c.quote}</blockquote>
              <p>
                {c.filename} · {c.edition}
              </p>
              {safeSourceUrl(c.source_url) && (
                <a
                  href={safeSourceUrl(c.source_url)!}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open source
                </a>
              )}
            </details>
          ))}
        </div>
      )}
      {result.limitations.length > 0 && (
        <details className="lm-limitations">
          <summary>About this answer</summary>
          {result.limitations.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </details>
      )}
    </div>
  );
}
function readGuest(): ChatMessage[] {
  try {
    const saved = JSON.parse(
      sessionStorage.getItem("legalmind-guest") || "null",
    );
    return saved && saved.until > Date.now() ? saved.messages : [];
  } catch {
    return [];
  }
}
export function ChatPage({ id }: { id?: string }) {
  const { user, loading } = useSession();
  const router = useRouter();
  const userId = user?.id;
  const chats = useData<Chat[]>(user ? "/chats" : null);
  const [messages, setMessages] = useState<ChatMessage[]>([]),
    [question, setQuestion] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sidebar, setSidebar] = useState(false);
  const [pending, setPending] = useState(""),
    [retry, setRetry] = useState<{
      question: string;
      request_id: string;
    } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const draftId = useRef<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const rows =
          id && userId
            ? (await api<Chat>("/chats/" + id, undefined, controller.signal))
                .messages || []
            : await Promise.resolve(id ? [] : readGuest());
        if (!controller.signal.aborted) setMessages(rows);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      }
    }
    void load();
    if (id && !userId && !loading)
      router.replace("/login?next=" + encodeURIComponent("/ask/" + id));
    return () => {
      controller.abort();
      abort.current?.abort();
    };
  }, [id, userId, loading, router]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);
  async function saveGuest(navigate = true) {
    const created = await api<Chat>("/chats/import", {
      messages: messages.map(({ question, response }) => ({
        question,
        response,
      })),
    });
    sessionStorage.removeItem("legalmind-guest");
    if (navigate) router.push("/ask/" + created.id);
    return created.id;
  }
  async function send(q: string, requestId = crypto.randomUUID()) {
    if (!q.trim() || busy) return;
    setError("");
    setBusy(true);
    setPending(q);
    setRetry({ question: q, request_id: requestId });
    const controller = new AbortController();
    abort.current = controller;
    try {
      let chatId = id || draftId.current;
      if (user && !chatId) {
        if (messages.length) chatId = await saveGuest(false);
        else {
          const chat = await api<Chat>("/chats", {}, controller.signal);
          chatId = chat.id;
        }
        draftId.current = chatId;
        // Send before navigating, so route cleanup cannot cancel this first exchange.
      }
      let message: ChatMessage;
      if (user && chatId) {
        message = await api<ChatMessage>(
          "/chats/" + chatId + "/ask",
          { question: q, request_id: requestId },
          controller.signal,
        );
      } else {
        const history = messages.slice(-10).flatMap((m) => [
          { role: "user", content: m.question },
          { role: "assistant", content: m.response.answer.slice(0, 8000) },
        ]);
        const response = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q, history }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok && result.status !== "service_unavailable")
          throw new Error(
            result.detail || "Unable to get an answer. Please retry.",
          );
        if (result.status === "service_unavailable")
          throw new Error(
            result.answer || "The answer service is temporarily unavailable.",
          );
        message = { id: requestId, question: q, response: result };
      }
      const updated = [...messages, message];
      setMessages(updated);
      setQuestion("");
      setRetry(null);
      if (!user)
        sessionStorage.setItem(
          "legalmind-guest",
          JSON.stringify({
            until: Date.now() + 12 * 60 * 60 * 1000,
            messages: updated.slice(-20),
          }),
        );
      if (user && chatId !== id) router.replace("/ask/" + chatId);
      void chats.reload();
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        setPending("");
      }
    }
  }
  return (
    <div className="lm-chat-layout">
      <button
        className="lm-mobile-chats lm-button secondary"
        onClick={() => setSidebar(!sidebar)}
        aria-expanded={sidebar}
      >
        Conversations
      </button>
      <aside className={"lm-chat-sidebar " + (sidebar ? "open" : "")}>
        <div className="lm-sidebar-head">
          <h2>Your conversations</h2>
          <button
            className="lm-button small"
            disabled={busy}
            onClick={() => {
              sessionStorage.removeItem("legalmind-guest");
              draftId.current = null;
              setMessages([]);
              setQuestion("");
              setError("");
              setSidebar(false);
              router.push("/ask");
            }}
          >
            New chat
          </button>
        </div>
        {user ? (
          <>
            <State error={chats.error} />
            <More {...chats} />
            {chats.data?.map((c) => (
              <Link
                key={c.id}
                href={"/ask/" + c.id}
                className={id === c.id ? "selected" : ""}
                onClick={() => setSidebar(false)}
              >
                {c.title}
              </Link>
            ))}
            {!chats.data?.length && (
              <p className="lm-note">
                Your saved conversations will appear here.
              </p>
            )}
          </>
        ) : (
          <p className="lm-note">
            <Link href="/login?next=/ask">Log in</Link> or{" "}
            <Link href="/register?next=/ask">register</Link> to save your
            conversations.
          </p>
        )}
        <p className="lm-sidebar-foot">
          Legal information with sources.
          <br />
          Check how the law applies with a qualified Wakeel.
        </p>
      </aside>
      <section className="lm-chat-main" aria-label="AI conversation">
        <div className="lm-chat-title">
          <div>
            <h1>Ask LegalMind</h1>
            <p>
              {id
                ? "Saved to your account"
                : "Guest conversations stay in this tab for up to 12 hours."}
            </p>
          </div>
          <span className="lm-badge">Legal assistant</span>
        </div>
        {user && !id && messages.length > 0 && (
          <div className="lm-banner">
            Your guest conversation is still here.{" "}
            <button
              disabled={busy}
              onClick={() => void saveGuest().catch((e) => setError(e.message))}
            >
              Save and continue
            </button>
          </div>
        )}
        <div className="lm-chat-messages" aria-live="polite">
          {!messages.length && !busy && (
            <div className="lm-chat-welcome">
              <span className="lm-seal">§</span>
              <h2>Start with your question.</h2>
              <p>
                Describe what happened, or ask about a law or section. You can
                ask follow-up questions here.
              </p>
              <div className="lm-suggestions">
                {[
                  "A shopkeeper refused to give me a receipt. What can I do?",
                  "What does Section 3 of the Punjab Prevention of Gambling Ordinance 1978 say?",
                ].map((q) => (
                  <button key={q} onClick={() => setQuestion(q)}>
                    {q}
                    <span>↗</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <article className="lm-chat-turn" key={m.id}>
              <div className="lm-user-bubble" dir="auto">
                {m.question}
              </div>
              <div className="lm-assistant-bubble">
                <p className="lm-speaker">LegalMind</p>
                <Answer result={m.response} />
              </div>
            </article>
          ))}
          {busy && (
            <>
              <div className="lm-user-bubble">{pending}</div>
              <p className="lm-typing" role="status">
                Finding sources and preparing your answer<span>…</span>
              </p>
            </>
          )}
          {error && (
            <div className="lm-error" role="alert">
              {error}
              {retry && (
                <button
                  className="lm-link"
                  disabled={busy}
                  onClick={() => void send(retry.question, retry.request_id)}
                >
                  Retry message
                </button>
              )}
            </div>
          )}
          <div ref={end} />
        </div>
        <form
          className="lm-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send(question);
          }}
        >
          <label className="sr-only" htmlFor="chat-input">
            Your question
          </label>
          <textarea
            id="chat-input"
            value={question}
            maxLength={4000}
            rows={2}
            placeholder="Ask a legal question…"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(question);
              }
            }}
          />
          <button
            className="lm-button"
            disabled={busy || !question.trim() || loading}
          >
            Send <span aria-hidden="true">↑</span>
          </button>
          <p>Enter to send · Shift + Enter for a new line</p>
        </form>
      </section>
    </div>
  );
}
