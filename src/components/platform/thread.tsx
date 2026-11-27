"use client";
/**
 * One message thread, reused by general chat and by each case discussion.
 * `source` is "/conversations/{id}" (general) or "/cases/{id}/messages" (case).
 * General and case threads never share messages.
 */
import { useEffect, useRef, useState } from "react";
import { api, date, errorMessage, type Message } from "@/lib/platform";
import { readConversation, updateData } from "@/lib/platform-cache";
import { useSession } from "./session";
import { Alert, Button, EmptyState, ErrorState, Skeleton, useData } from "./ui";

type ThreadData = { messages?: Message[] };
export function Thread({
  source,
  disabled,
  emptyText = "No messages yet. Start the conversation.",
  placeholder = "Write a message…",
}: {
  source: string;
  /** Reason the composer is unavailable (e.g. the case is closed). */
  disabled?: string;
  emptyText?: string;
  placeholder?: string;
}) {
  const { user } = useSession();
  const general = source.startsWith("/conversations/");
  const id = source.split("/")[2];
  const thread = useData<ThreadData>(source);
  const [draft, setDraft] = useState("");
  const [older, setOlder] = useState<Message[]>([]);
  const [exhausted, setExhausted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const pending = useRef<{ body: string; request_id: string } | null>(null);
  const messages = [...older, ...(thread.data?.messages || [])].filter(
    (m, index, all) => all.findIndex((x) => x.id === m.id) === index,
  );
  const last = messages.at(-1);
  useEffect(() => {
    const node = viewport.current;
    if (node && follow.current) node.scrollTo({ top: node.scrollHeight });
  }, [last?.id]);
  // Opening the general thread (or receiving while it is open) marks it read.
  const unreadFromPeer =
    general && last && last.sender_id !== user?.id && !last.read_at ? last.id : "";
  useEffect(() => {
    if (!unreadFromPeer || !user || document.visibilityState !== "visible") return;
    void api<{ read_at: string }>(source + "/read", {})
      .then((result) => readConversation(id, user.id, result.read_at, user.id))
      .catch(() => {});
  }, [unreadFromPeer, source, id, user]);

  async function send() {
    const body = draft.trim();
    if (!body || busy) return;
    // The same request id is reused on retry, so a message is never duplicated.
    if (pending.current?.body !== body)
      pending.current = { body, request_id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const sent = await api<Message>(
        (general ? source : source.replace(/\/messages$/, "")) + "/messages",
        pending.current,
      );
      follow.current = true;
      updateData<ThreadData>(source, (current) => ({
        ...current,
        messages: current.messages?.some((m) => m.id === sent.id)
          ? current.messages
          : [...(current.messages || []), sent],
      }));
      pending.current = null;
      setDraft("");
    } catch (e) {
      setError(errorMessage(e, "Your message could not be sent. Please try again."));
    } finally {
      setBusy(false);
    }
  }
  async function loadOlder() {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    const node = viewport.current;
    const before = node ? node.scrollHeight - node.scrollTop : 0;
    try {
      const result = await api<ThreadData>(source + "?before=" + messages[0].id);
      const rows = result.messages || [];
      if (rows.length < 100) setExhausted(true);
      setOlder((current) => [...rows, ...current]);
      requestAnimationFrame(() => {
        if (node) node.scrollTop = node.scrollHeight - before;
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingOlder(false);
    }
  }
  if (thread.data === null)
    return thread.error ? (
      <ErrorState message={thread.error} onRetry={thread.reload} />
    ) : (
      <div style={{ padding: 18 }}>
        <Skeleton rows={4} />
      </div>
    );
  return (
    <div className="lm-thread">
      <div
        className="lm-bubbles"
        ref={viewport}
        role="log"
        aria-live="polite"
        aria-label="Messages"
        onScroll={(event) => {
          const node = event.currentTarget;
          follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 90;
        }}
      >
        {messages.length >= 100 && !exhausted && (
          <Button variant="ghost" size="small" busy={loadingOlder} onClick={() => void loadOlder()}>
            Load earlier messages
          </Button>
        )}
        {messages.length === 0 && <EmptyState icon="message" title={emptyText} />}
        {messages.map((m) => (
          <div key={m.id} className={"lm-bubble " + (m.sender_id === user?.id ? "mine" : "theirs")}>
            <p dir="auto">{m.body}</p>
            <small>
              {date(m.created_at)}
              {general && m.sender_id === user?.id && m.read_at ? " · Read" : ""}
            </small>
          </div>
        ))}
      </div>
      {error && (
        <div style={{ padding: "0 14px 10px" }}>
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      {disabled ? (
        <p className="lm-composer-row lm-muted lm-small">{disabled}</p>
      ) : (
        <form
          className="lm-composer-row"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <textarea
            value={draft}
            rows={1}
            maxLength={8000}
            placeholder={placeholder}
            aria-label="Message"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter sends; Shift+Enter adds a line. IME composition is left alone.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <Button type="submit" icon="send" busy={busy} disabled={!draft.trim()} label="Send message" />
        </form>
      )}
    </div>
  );
}
