"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  date,
  type Conversation,
  type Message,
  type Wakeel,
  type Preparation,
} from "@/lib/platform";
import { useSession } from "./session";
import { ConnectionStatus } from "./realtime";
import { updateData, readConversation } from "@/lib/platform-cache";
import {
  More,
  CardLink,
  Field,
  Form,
  Heading,
  State,
  text,
  useData,
} from "./ui";

export function Wakeels({ id }: { id?: string }) {
  const [search, setSearch] = useState("");
  const list = useData<Wakeel[]>(id ? null : "/wakeels" + search);
  const profile = useData<Wakeel>(id ? "/wakeels/" + id : null);
  const { user } = useSession();
  const router = useRouter();
  const [error, setError] = useState("");
  async function contact(w: Wakeel) {
    if (!user) {
      router.push("/login?next=" + encodeURIComponent("/wakeels/" + w.id));
      return;
    }
    try {
      const c = await api<Conversation>("/conversations", { wakeel_id: w.id });
      router.push("/messages/" + c.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (id)
    return (
      <>
        <Link className="lm-back" href="/wakeels">
          ← Find a Wakeel
        </Link>
        <State error={profile.error || error} loading={!profile.data} />
        {profile.data && (
          <div className="lm-profile-grid">
            <section className="lm-card">
              <span className="lm-avatar">{profile.data.name.charAt(0)}</span>
              <h1>{profile.data.name}</h1>
              <p>
                {profile.data.specialization} · {profile.data.city}
              </p>
              <span className="lm-badge">Verified Wakeel</span>
              <p>{profile.data.experience} years of experience</p>
              <p>Bar registration {profile.data.bar_number}</p>
              {(!user || user.role === "user") && (
                <button
                  className="lm-button"
                  onClick={() => void contact(profile.data!)}
                >
                  Start a conversation
                </button>
              )}
            </section>
            <section className="lm-card">
              <h2>Professional background</h2>
              <p className="lm-prose">
                {profile.data.biography ||
                  "This Wakeel has not added a biography yet."}
              </p>
              <h2>Verified engagement reviews</h2>
              {profile.data.reviews?.length ? (
                profile.data.reviews.map((r) => (
                  <div key={r.id} className="lm-list-item">
                    <strong>{r.rating} / 5</strong>
                    <p>{r.body}</p>
                    <small>{date(r.created_at)}</small>
                  </div>
                ))
              ) : (
                <p className="lm-note">No completed engagement reviews yet.</p>
              )}
            </section>
          </div>
        )}
      </>
    );
  return (
    <>
      <Heading title="Find the right Wakeel.">
        <p>Connect with verified professionals for your legal needs.</p>
      </Heading>
      <Form
        className="lm-filter"
        submit="Search"
        onSubmit={async (form) => {
          setSearch(
            "?" +
              new URLSearchParams({
                q: text(form, "q"),
                city: text(form, "city"),
                specialization: text(form, "specialization"),
              }),
          );
        }}
      >
        <Field label="Name" name="q" required={false} />
        <Field label="City" name="city" required={false} />
        <Field label="Specialization" name="specialization" required={false} />
      </Form>
      <State
        error={list.error || error}
        loading={!list.data}
        empty={
          list.data?.length === 0
            ? "No verified Wakeels match this search."
            : undefined
        }
      />
      <div className="lm-grid">
        {list.data?.map((w) => (
          <article className="lm-card" key={w.id}>
            <span className="lm-avatar">{w.name.charAt(0)}</span>
            <span className="lm-badge">Verified</span>
            <h2>{w.name}</h2>
            <p>{w.specialization}</p>
            <p>
              {w.city} · {w.experience} years
            </p>
            <p className="lm-note">
              {w.review_count
                ? w.rating?.toFixed(1) + " / 5 · " + w.review_count + " reviews"
                : "No reviews yet"}
            </p>
            <Link className="lm-button secondary" href={"/wakeels/" + w.id}>
              View profile ↗
            </Link>
          </article>
        ))}
      </div>
      <More {...list} />
    </>
  );
}

export function Messages({ id }: { id?: string }) {
  const { user } = useSession();
  const router = useRouter();
  const list = useData<Conversation[]>("/conversations"),
    thread = useData<Conversation>(id ? "/conversations/" + id : null);
  const [message, setMessage] = useState(""),
    [reported, setReported] = useState(false),
    [older, setOlder] = useState<NonNullable<Conversation["messages"]>>([]),
    [moreError, setMoreError] = useState("");
  const messages = [...older, ...(thread.data?.messages || [])].filter(
    (m, i, all) => all.findIndex((x) => x.id === m.id) === i,
  );
  const messageViewport = useRef<HTMLDivElement>(null);
  const shouldFollow = useRef(true);
  const pendingMessage = useRef<{ body: string; request_id: string } | null>(
    null,
  );
  const lastMessage = messages.at(-1)?.id;
  useEffect(() => {
    const node = messageViewport.current;
    if (node && shouldFollow.current)
      node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [lastMessage]);

  return (
    <>
      <Heading title="Your conversations">
        <ConnectionStatus />
        <Link href="/wakeels">Find a Wakeel ↗</Link>
      </Heading>
      <div className="lm-messaging">
        <aside className="lm-card lm-thread-list">
          <State error={list.error} loading={!list.data} />
          <More {...list} />
          {list.data?.map((c) => (
            <Link
              key={c.id}
              href={"/messages/" + c.id}
              className={c.id === id ? "selected" : ""}
            >
              {c.peer_name}
              {c.unread > 0 && (
                <span className="lm-badge">{c.unread} unread</span>
              )}
            </Link>
          ))}
          {list.data?.length === 0 && <p>No conversations yet.</p>}
        </aside>
        <section className="lm-card">
          {!id ? (
            <p className="lm-empty">Choose a conversation to read and reply.</p>
          ) : (
            <>
              <State error={thread.error || moreError} loading={!thread.data} />
              {thread.data && (
                <>
                  <div className="lm-panel-heading">
                    <h2>{thread.data.peer_name}</h2>
                    <button
                      className="lm-link"
                      onClick={() =>
                        void api<{ read_at: string }>(
                          "/conversations/" + id + "/read",
                          {},
                        )
                          .then((result) =>
                            readConversation(
                              id!,
                              user!.id,
                              result.read_at,
                              user!.id,
                            ),
                          )
                          .catch((e) => setMoreError(e.message))
                      }
                    >
                      Mark read
                    </button>
                  </div>
                  {messages.length >= 100 && (
                    <button
                      className="lm-link"
                      onClick={() =>
                        void api<Conversation>(
                          "/conversations/" + id + "?before=" + messages[0].id,
                        )
                          .then((c) =>
                            setOlder([...(c.messages || []), ...older]),
                          )
                          .catch((e) => setMoreError(e.message))
                      }
                    >
                      Load earlier messages
                    </button>
                  )}
                  <div
                    className="lm-human-messages"
                    ref={messageViewport}
                    onScroll={(e) => {
                      const node = e.currentTarget;
                      shouldFollow.current =
                        node.scrollHeight - node.scrollTop - node.clientHeight <
                        90;
                    }}
                  >
                    {messages.map((m) => (
                      <div
                        className={
                          m.sender_id === user?.id
                            ? "lm-user-bubble"
                            : "lm-peer-bubble"
                        }
                        key={m.id}
                      >
                        <p dir="auto">{m.body}</p>
                        <small>
                          {date(m.created_at)}
                          {m.sender_id === user?.id && m.read_at
                            ? " · Read"
                            : ""}
                        </small>
                      </div>
                    ))}
                  </div>
                  <Form
                    submit="Send message"
                    onSubmit={async () => {
                      if (pendingMessage.current?.body !== message)
                        pendingMessage.current = {
                          body: message,
                          request_id: crypto.randomUUID(),
                        };
                      const sent = await api<Message>(
                        "/conversations/" + id + "/messages",
                        pendingMessage.current,
                      );
                      shouldFollow.current = true;
                      updateData<Conversation>(
                        "/conversations/" + id,
                        (current) => ({
                          ...current,
                          messages: current.messages?.some(
                            (m) => m.id === sent.id,
                          )
                            ? current.messages
                            : [...(current.messages || []), sent],
                        }),
                      );
                      pendingMessage.current = null;
                      setMessage("");
                    }}
                  >
                    <label className="lm-field">
                      Message
                      <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        required
                        maxLength={8000}
                        rows={3}
                      />
                    </label>
                  </Form>
                  <div className="lm-actions">
                    {user?.role === "user" && (
                      <Link
                        className="lm-button secondary"
                        href={"/agreements/request/" + id}
                      >
                        Request contract preparation
                      </Link>
                    )}
                    {user?.role === "wakeel" && (
                      <Link
                        className="lm-button secondary"
                        href={"/agreements/new/" + id}
                      >
                        Prepare a contract
                      </Link>
                    )}
                  </div>
                  <details>
                    <summary>Report this conversation</summary>
                    {reported ? (
                      <p>Your report was sent for review.</p>
                    ) : (
                      <Form
                        submit="Submit report"
                        onSubmit={async (f) => {
                          await api("/reports", {
                            conversation_id: id,
                            reason: text(f, "reason"),
                          });
                          setReported(true);
                        }}
                      >
                        <Field
                          label="Reason (at least 10 characters)"
                          name="reason"
                          rows={3}
                        />
                      </Form>
                    )}
                  </details>
                </>
              )}
            </>
          )}
        </section>
      </div>
      <button className="lm-link" onClick={() => router.refresh()}>
        Refresh view
      </button>
    </>
  );
}

export function PreparationForm({
  conversationId,
}: {
  conversationId: string;
}) {
  const router = useRouter();
  return (
    <>
      <Heading title="Request contract preparation">
        <p>
          Describe your requirements. Your Wakeel will prepare the agreement for
          you to review.
        </p>
      </Heading>
      <Form
        className="lm-card"
        submit="Send preparation request"
        onSubmit={async (f) => {
          await api<Preparation>("/preparations", {
            conversation_id: conversationId,
            title: text(f, "title"),
            requirements: text(f, "requirements"),
          });
          router.push("/agreements");
        }}
      >
        <Field label="Request title" name="title" />
        <Field
          label="Requirements and background"
          name="requirements"
          rows={6}
        />
      </Form>
    </>
  );
}

export function Dashboard() {
  const { user } = useSession();
  const notes =
    useData<
      { id: string; title: string; href: string; read_at: string | null }[]
    >("/notifications");
  return (
    <>
      <Heading title={"Welcome, " + user?.name.split(" ")[0] + "."}>
        <p>
          {user?.role === "wakeel"
            ? "Manage your legal practice and client work."
            : user?.role === "admin"
              ? "Review activity and manage platform access."
              : "Your research, conversations, and legal work in one place."}
        </p>
      </Heading>
      {user?.role === "wakeel" && (
        <p className="lm-banner">
          Professional verification ·{" "}
          {user.professional?.verification || "pending"}.{" "}
          <Link href="/profile">Manage your profile</Link>
        </p>
      )}
      <div className="lm-grid">
        <CardLink
          href="/ask"
          title="Legal assistant"
          description="Ask questions and revisit your saved research."
        />
        <CardLink
          href="/messages"
          title={
            user?.role === "wakeel" ? "Client conversations" : "Your Wakeels"
          }
          description="Read and respond to your messages."
        />
        <CardLink
          href="/agreements"
          title="Agreements"
          description="Review requests, proposals, signatures, and versions."
        />
        <CardLink
          href="/cases"
          title="Cases"
          description="Documents, important dates, and updates."
        />
        <CardLink
          href="/profile"
          title="Your profile"
          description="Keep your account and professional details current."
        />
        <CardLink
          href={user?.role === "admin" ? "/admin" : "/wakeels"}
          title={user?.role === "admin" ? "Administration" : "Discover Wakeels"}
          description={
            user?.role === "admin"
              ? "Verify professionals and review disputes."
              : "Find a verified professional for your needs."
          }
        />
      </div>
      <section className="lm-section">
        <div className="lm-panel-heading">
          <h2>Recent notifications</h2>
          <Link href="/notifications">View all</Link>
        </div>
        <State error={notes.error} loading={!notes.data} />
        {notes.data?.slice(0, 5).map((n) => (
          <Link className="lm-list-item" key={n.id} href={n.href}>
            {n.title}
            {!n.read_at && <span className="lm-badge">Unread</span>}
          </Link>
        ))}
        {notes.data?.length === 0 && (
          <p className="lm-note">You’re all caught up.</p>
        )}
      </section>
    </>
  );
}
export function HireForm(_props: { wakeelId: string }) { return null; }
