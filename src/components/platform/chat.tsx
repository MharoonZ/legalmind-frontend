"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, guestAskError, type Chat, type ChatMessage } from "@/lib/platform";
import type { AskResponse } from "@/lib/ask";
import { safeSourceUrl } from "@/lib/source-url";
import { useSession } from "./session";
import { More, State, useData } from "./ui";
import { Icon } from "./icons";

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
  const viewport = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const scrollAnchor = useRef<{ height: number; top: number } | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const draftId = useRef<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const saved =
          id && userId
            ? await api<Chat>("/chats/" + id, undefined, controller.signal)
            : null;
        const rows = saved?.messages || (id ? [] : readGuest());
        if (!controller.signal.aborted) {
          setMessages(rows);
          setHasMore(!!saved?.has_more);
        }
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
  useLayoutEffect(() => {
    const node = viewport.current;
    if (!node) return;
    if (scrollAnchor.current) {
      node.scrollTop =
        scrollAnchor.current.top +
        node.scrollHeight -
        scrollAnchor.current.height;
      scrollAnchor.current = null;
    } else if (stickToBottom.current) {
      node.scrollTo({
        top: node.scrollHeight,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    }
  }, [messages, busy]);
  async function earlier() {
    if (!id || !messages.length || olderBusy) return;
    setOlderBusy(true);
    try {
      const result = await api<Chat>(
        "/chats/" + id + "?before=" + messages[0].id,
      );
      const node = viewport.current;
      if (node)
        scrollAnchor.current = {
          height: node.scrollHeight,
          top: node.scrollTop,
        };
      stickToBottom.current = false;
      setMessages((current) => [...(result.messages || []), ...current]);
      setHasMore(!!result.has_more);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOlderBusy(false);
    }
  }
  async function saveGuest(navigate = true) {
    const created = await api<Chat>("/chats/import", {
      // The server compares each question with its own normalised echo, so send that echo.
      messages: messages.map(({ question, response }) => ({
        question: response.question || question,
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
    setQuestion("");
    stickToBottom.current = true;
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
        const result = await response.json().catch(() => null);
        if (!result || (!response.ok && result.status !== "service_unavailable"))
          throw new Error(guestAskError(response.status, result?.detail));
        if (result.status === "service_unavailable")
          throw new Error(
            result.answer || "The answer service is temporarily unavailable.",
          );
        message = { id: requestId, question: q, response: result };
      }
      const updated = [...messages, message];
      setMessages(updated);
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
        <Icon name="message" size={16} />
        Conversations
      </button>
      {sidebar && (
        <button
          className="lm-chat-scrim"
          aria-label="Close conversations"
          onClick={() => setSidebar(false)}
        />
      )}
      <aside className={"lm-chat-sidebar " + (sidebar ? "open" : "")}>
        <div className="lm-sidebar-head">
          <h2>Your conversations</h2>
          <button
            className="lm-button small"
            disabled={busy}
            onClick={() => {
              sessionStorage.removeItem("legalmind-guest");
              draftId.current = null;
              setHasMore(false);
              setRetry(null);
              stickToBottom.current = true;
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
                {c.title_status === "generating"
                  ? "Naming conversation…"
                  : c.title}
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
        <Link className="lm-chat-find" href="/wakeels">
          <Icon name="scale" size={17} />
          <span>
            <strong>Need professional advice?</strong>
            Browse verified Wakeels
          </span>
          <Icon name="chevronRight" size={15} />
        </Link>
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
                : user
                  ? "New conversation · saved when you send"
                  : "Guest conversations stay in this tab for up to 12 hours."}
            </p>
          </div>
          {chats.data?.find((chat) => chat.id === id)?.title_status ===
          "failed" ? (
            <button
              className="lm-link"
              onClick={() =>
                void api("/chats/" + id + "/title", {}).catch((e) =>
                  setError(e.message),
                )
              }
            >
              Retry conversation title
            </button>
          ) : (
            <span className="lm-badge" data-tone="primary">
              Legal assistant
            </span>
          )}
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
        <div className="lm-chat-viewport">
          <div
            className="lm-chat-messages"
            ref={viewport}
            aria-live="polite"
            onScroll={(e) => {
              const node = e.currentTarget;
              const near =
                node.scrollHeight - node.scrollTop - node.clientHeight < 90;
              stickToBottom.current = near;
              setAtBottom(near);
            }}
          >
            {hasMore && (
              <div className="lm-older">
                <button
                  className="lm-link"
                  disabled={olderBusy}
                  onClick={() => void earlier()}
                >
                  {olderBusy ? "Loading…" : "Load earlier messages"}
                </button>
              </div>
            )}
            {!messages.length && !busy && !retry && (
              <div className="lm-chat-welcome">
                <span className="lm-seal" aria-hidden="true">
                  <Icon name="scale" size={22} />
                </span>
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
                      <Icon name="arrowRight" size={15} />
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
            {(busy || retry) && (
              <article className="lm-chat-turn">
                <div className="lm-user-bubble" dir="auto">
                  {pending || retry?.question}
                </div>
                {busy && (
                  <p className="lm-typing" role="status">
                    Finding sources and preparing your answer<span>…</span>
                  </p>
                )}
              </article>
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
          </div>
          {!atBottom && messages.length > 0 && (
            <button
              className="lm-jump-latest"
              onClick={() => {
                stickToBottom.current = true;
                viewport.current?.scrollTo({
                  top: viewport.current.scrollHeight,
                  behavior: "smooth",
                });
              }}
            >
              Latest message ↓
            </button>
          )}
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
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send(question);
              }
            }}
          />
          <button
            className="lm-button"
            disabled={busy || !question.trim() || loading}
          >
            Send <Icon name="send" size={15} />
          </button>
          <p>Enter to send · Shift + Enter for a new line</p>
        </form>
      </section>
    </div>
  );
}
