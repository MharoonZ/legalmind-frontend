"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  date,
  label,
  type Admin,
  type Agreement,
  type Case,
  type Notification,
  type Report,
  type Review,
} from "@/lib/platform";
import { useSession } from "./session";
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

export function Cases({
  id,
  newAgreement,
}: {
  id?: string;
  newAgreement?: string;
}) {
  const list = useData<Case[]>(!id && !newAgreement ? "/cases" : null),
    detail = useData<Case>(id ? "/cases/" + id : null);
  const { user } = useSession();
  const router = useRouter();
  const [notice, setNotice] = useState("");
  if (newAgreement)
    return (
      <>
        <Heading title="Open a case" />
        <Form
          className="lm-card"
          submit="Create case"
          onSubmit={async (f) => {
            const c = await api<Case>("/cases", {
              agreement_id: newAgreement,
              title: text(f, "title"),
              description: text(f, "description"),
              important_date: text(f, "important_date") || null,
            });
            router.push("/cases/" + c.id);
          }}
        >
          <Field label="Case title" name="title" />
          <Field label="Case details" name="description" rows={5} />
          <Field
            label="Important date"
            name="important_date"
            type="date"
            required={false}
          />
        </Form>
      </>
    );
  if (!id)
    return (
      <>
        <Heading title="Your cases">
          <p>
            Track the work, documents and dates associated with your agreements.
          </p>
        </Heading>
        <State error={list.error} loading={!list.data} />
        <More {...list} />
        <div className="lm-stack">
          {list.data?.map((c) => (
            <CardLink
              key={c.id}
              href={"/cases/" + c.id}
              title={c.title}
              status={c.status}
              description={
                c.important_date
                  ? "Important date · " + c.important_date
                  : undefined
              }
            />
          ))}
        </div>
        {list.data?.length === 0 && (
          <p className="lm-empty">Open a case from a signed agreement.</p>
        )}
      </>
    );
  const c = detail.data;
  return (
    <>
      <Link className="lm-back" href="/cases">
        ← Cases
      </Link>
      <State error={detail.error} loading={!c} />
      {c && (
        <>
          <Heading title={c.title}>
            <span className="lm-badge">{label(c.status)}</span>
            <p>
              {c.important_date ? "Important date · " + c.important_date : ""}
            </p>
          </Heading>
          <div className="lm-detail-grid">
            <section className="lm-card">
              <p className="lm-prose">{c.description}</p>
              <Link href={"/agreements/" + c.agreement_id}>
                Related agreement ↗
              </Link>
              <h2 className="lm-section-title">Case updates</h2>
              {c.updates?.map((u) => (
                <div className="lm-list-item" key={u.id}>
                  <p className="lm-prose">{u.note}</p>
                  <small>
                    {label(u.status)} · {date(u.created_at)}
                    {u.important_date ? " · Due " + u.important_date : ""}
                  </small>
                </div>
              ))}
              <Form
                submit="Add update"
                onSubmit={async (f) => {
                  await api("/cases/" + id + "/updates", {
                    note: text(f, "note"),
                    status: text(f, "status") || c.status,
                    important_date: text(f, "important_date") || null,
                  });
                  await detail.reload();
                  setNotice("Update saved.");
                }}
              >
                <Field label="Note or update" name="note" rows={4} />
                {user?.id === c.wakeel_id && (
                  <label className="lm-field">
                    Case status
                    <select name="status" defaultValue={c.status}>
                      {["OPEN", "IN_PROGRESS", "ON_HOLD", "CLOSED"].map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <Field
                  label="Important date"
                  name="important_date"
                  type="date"
                  value={c.important_date || ""}
                  required={false}
                />
              </Form>
            </section>
            <aside className="lm-card">
              <h2>Private documents</h2>
              {c.attachments?.map((a) => (
                <a
                  className="lm-list-item"
                  key={a.id}
                  href={"/api/platform/cases/" + id + "/attachments/" + a.id}
                >
                  {a.filename} ↓
                </a>
              ))}
              {!c.attachments?.length && <p>No documents uploaded.</p>}
              <Form
                submit="Upload document"
                onSubmit={async (f) => {
                  await api("/cases/" + id + "/attachments", f);
                  await detail.reload();
                  setNotice("Document uploaded.");
                }}
              >
                <label className="lm-field">
                  PDF, PNG or JPEG · up to 5 MB
                  <input
                    type="file"
                    name="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    required
                  />
                </label>
              </Form>
            </aside>
          </div>
          {notice && (
            <p role="status" className="lm-banner">
              {notice}
            </p>
          )}
        </>
      )}
    </>
  );
}
export function Notifications() {
  const result = useData<Notification[]>("/notifications");
  const [error, setError] = useState("");
  return (
    <>
      <Heading title="Notifications" />
      <State error={result.error || error} loading={!result.data} />
      <More {...result} />
      <div className="lm-stack">
        {result.data?.map((n) => (
          <article className="lm-card lm-notification" key={n.id}>
            <div>
              <Link href={n.href}>{n.title}</Link>
              <p>{date(n.created_at)}</p>
            </div>
            {!n.read_at && (
              <button
                className="lm-button secondary small"
                onClick={() =>
                  void api("/notifications/" + n.id + "/read", {})
                    .then(() => result.reload())
                    .catch((e) => setError(e.message))
                }
              >
                Mark read
              </button>
            )}
          </article>
        ))}
      </div>
      {result.data?.length === 0 && (
        <p className="lm-empty">You’re all caught up.</p>
      )}
    </>
  );
}
export function Profile({ settings = false }: { settings?: boolean }) {
  const { user, refresh } = useSession();
  const [notice, setNotice] = useState("");
  const reviews = useData<Review[]>("/reviews");
  return (
    <>
      <Heading title={settings ? "Account settings" : "Your profile"} />
      {!settings && (
        <p>
          <Link href="/settings">Account settings</Link>
        </p>
      )}
      {notice && (
        <p className="lm-banner" role="status">
          {notice}
        </p>
      )}
      <div className="lm-detail-grid">
        <section className="lm-card">
          <Form
            submit="Save profile"
            onSubmit={async (f) => {
              await api("/auth/profile", {
                name: text(f, "name"),
                city: text(f, "city"),
                biography: text(f, "biography"),
                specialization: text(f, "specialization"),
                experience: Number(text(f, "experience") || 0),
              });
              await refresh();
              setNotice("Profile updated.");
            }}
          >
            <Field label="Full name" name="name" value={user?.name} />
            <Field
              label="City"
              name="city"
              value={user?.city}
              required={false}
            />
            <p>Email · {user?.email}</p>
            {user?.role === "wakeel" && (
              <>
                <p className="lm-badge">
                  Verification · {user.professional?.verification}
                </p>
                <p>{user.professional?.verification_reason}</p>
                <p>Bar number · {user.professional?.bar_number}</p>
                <Field
                  label="Specialization"
                  name="specialization"
                  value={user.professional?.specialization}
                />
                <Field
                  label="Years of experience"
                  name="experience"
                  type="number"
                  value={user.professional?.experience}
                />
                <Field
                  label="Professional biography"
                  name="biography"
                  rows={5}
                  value={user.professional?.biography}
                  required={false}
                />
              </>
            )}
          </Form>
        </section>
        <section className="lm-card">
          <h2>Change password</h2>
          <Form
            submit="Update password"
            onSubmit={async (f) => {
              await api("/auth/password", {
                current_password: text(f, "current_password"),
                password: text(f, "password"),
              });
              setNotice(
                "Password updated. Other sessions have been signed out.",
              );
            }}
          >
            <Field
              label="Current password"
              name="current_password"
              type="password"
            />
            <Field
              label="New password (at least 6 characters)"
              minLength={6}
              name="password"
              type="password"
            />
          </Form>
        </section>
      </div>
      <section className="lm-card lm-section">
        <h2>Engagement reviews</h2>
        <State error={reviews.error} loading={!reviews.data} />
        <More {...reviews} />
        {reviews.data?.map((r) => (
          <div className="lm-list-item" key={r.id}>
            <strong>{r.rating} / 5</strong>
            <p>{r.body}</p>
            <small>{date(r.created_at)}</small>
          </div>
        ))}
        {reviews.data?.length === 0 && (
          <p>No completed engagement reviews yet.</p>
        )}
      </section>
    </>
  );
}
export function Administration() {
  const [offset, setOffset] = useState(0);
  const [messageOffset, setMessageOffset] = useState(0);
  const result = useData<Admin>("/admin?offset=" + offset);
  const [notice, setNotice] = useState(""),
    [view, setView] = useState<Report | Agreement | null>(null);
  const [viewError, setViewError] = useState("");
  async function act(action: string, id: string, f: FormData) {
    await api("/admin/actions", {
      action,
      resource_id: id,
      reason: text(f, "reason"),
      outcome: text(f, "outcome") || null,
    });
    await result.reload();
    setView(null);
    setNotice("Administrative decision recorded.");
  }
  return (
    <>
      <Heading title="Platform administration" />
      <div className="lm-actions">
        <button
          className="lm-button secondary"
          disabled={offset === 0}
          onClick={() => setOffset(Math.max(0, offset - 200))}
        >
          Previous page
        </button>
        <button
          className="lm-button secondary"
          disabled={
            !result.data ||
            Math.max(
              result.data.users.length,
              result.data.audit.length,
              result.data.reports.length,
              result.data.disputes.length,
            ) < 200
          }
          onClick={() => setOffset(offset + 200)}
        >
          Next page
        </button>
        <span>Page {offset / 200 + 1}</span>
      </div>
      <State error={result.error} loading={!result.data} />
      {notice && (
        <p role="status" className="lm-banner">
          {notice}
        </p>
      )}
      {result.data && (
        <>
          <div className="lm-stats">
            {Object.entries(result.data.counts).map(([k, v]) => (
              <div className="lm-card" key={k}>
                <strong>{v}</strong>
                <span>{label(k.replace("platform_", ""))}</span>
              </div>
            ))}
          </div>
          <section className="lm-section">
            <h2>Wakeel verification</h2>
            <div className="lm-grid">
              {result.data.wakeels.map((w) => (
                <article className="lm-card" key={w.user_id}>
                  <h3>
                    {result.data?.users.find((u) => u.id === w.user_id)?.name}
                  </h3>
                  <p>Bar number · {w.bar_number}</p>
                  <p>
                    {w.specialization} · {w.experience} years
                  </p>
                  <span className="lm-badge">{w.verification}</span>
                  <Form
                    submit="Record verification decision"
                    onSubmit={(f) => act(text(f, "decision"), w.user_id, f)}
                  >
                    <label className="lm-field">
                      Decision
                      <select name="decision">
                        <option value="verify">Verify</option>
                        <option value="reject">Reject</option>
                      </select>
                    </label>
                    <Field
                      name="reason"
                      label="Verification evidence and reason"
                      rows={3}
                    />
                  </Form>
                </article>
              ))}
            </div>
            {!result.data.wakeels.length && (
              <p className="lm-note">No Wakeel applications.</p>
            )}
          </section>
          <section className="lm-section">
            <h2>User management</h2>
            <div className="lm-grid">
              {result.data.users.map((u) => (
                <article className="lm-card" key={u.id}>
                  <h3>{u.name}</h3>
                  <p>{u.email}</p>
                  <p>
                    {u.role} · {u.active ? "Active" : "Suspended"}
                  </p>
                  {u.role !== "admin" && (
                    <Form
                      submit={u.active ? "Suspend account" : "Restore account"}
                      onSubmit={(f) =>
                        act(u.active ? "suspend" : "restore", u.id, f)
                      }
                    >
                      <Field name="reason" label="Reason" rows={2} />
                    </Form>
                  )}
                </article>
              ))}
            </div>
          </section>
          <section className="lm-section">
            <h2>Reports and disputes</h2>
            <State error={viewError} />
            <div className="lm-grid">
              {result.data.reports.map((r) => (
                <article className="lm-card" key={r.id}>
                  <h3>Content report</h3>
                  <p>{r.reason}</p>
                  <span className="lm-badge">{r.status}</span>
                  <button
                    className="lm-link"
                    onClick={() =>
                      void api<Report>("/admin/reports/" + r.id)
                        .then((report) => {
                          setMessageOffset(0);
                          setViewError("");
                          setView(report);
                        })
                        .catch((e) => setViewError(e.message))
                    }
                  >
                    Inspect reported messages
                  </button>
                  {r.status === "OPEN" && (
                    <Form
                      submit="Resolve report"
                      onSubmit={(f) => act("resolve_report", r.id, f)}
                    >
                      <Field name="reason" label="Resolution" rows={3} />
                    </Form>
                  )}
                  {r.resolution && <p>{r.resolution}</p>}
                </article>
              ))}
              {result.data.disputes.map((a) => (
                <article className="lm-card" key={a.id}>
                  <h3>{a.title}</h3>
                  <button
                    className="lm-link"
                    onClick={() =>
                      void api<Agreement>("/admin/disputes/" + a.id)
                        .then((agreement) => {
                          setViewError("");
                          setView(agreement);
                        })
                        .catch((e) => setViewError(e.message))
                    }
                  >
                    Inspect agreement history
                  </button>
                  <Form
                    submit="Resolve dispute"
                    onSubmit={(f) => act("resolve_dispute", a.id, f)}
                  >
                    <label className="lm-field">
                      Outcome
                      <select name="outcome">
                        <option value="ACTIVE">Resume signed agreement</option>
                        <option value="CANCELLED">Cancel agreement</option>
                      </select>
                    </label>
                    <Field
                      name="reason"
                      label="Resolution and evidence"
                      rows={3}
                    />
                  </Form>
                </article>
              ))}
            </div>
            {view && (
              <section className="lm-card lm-section">
                <button className="lm-link" onClick={() => setView(null)}>
                  Close inspection
                </button>
                {"messages" in view &&
                  view.messages?.map((m) => (
                    <p className="lm-prose" key={m.id}>
                      {m.body}
                    </p>
                  ))}
                {"messages" in view && (
                  <div className="lm-actions">
                    <button
                      className="lm-button secondary"
                      disabled={messageOffset === 0}
                      onClick={() => {
                        const next = Math.max(0, messageOffset - 200);
                        void api<Report>(
                          "/admin/reports/" + view.id + "?offset=" + next,
                        )
                          .then((r) => {
                            setView(r);
                            setMessageOffset(next);
                          })
                          .catch((e) => setViewError(e.message));
                      }}
                    >
                      Earlier messages
                    </button>
                    <button
                      className="lm-button secondary"
                      disabled={(view.messages?.length || 0) < 200}
                      onClick={() => {
                        const next = messageOffset + 200;
                        void api<Report>(
                          "/admin/reports/" + view.id + "?offset=" + next,
                        )
                          .then((r) => {
                            setView(r);
                            setMessageOffset(next);
                          })
                          .catch((e) => setViewError(e.message));
                      }}
                    >
                      Later messages
                    </button>
                  </div>
                )}
                {"versions" in view &&
                  view.versions?.map((v) => (
                    <div key={v.id}>
                      <h3>Version {v.number}</h3>
                      <dl className="lm-inspect-terms">
                        {Object.entries(v.terms).map(([k, value]) => (
                          <div key={k}>
                            <dt>{label(k)}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                {"events" in view &&
                  view.events?.map((e) => (
                    <p key={e.id}>
                      {label(e.action)} · {e.reason} · {date(e.created_at)}
                    </p>
                  ))}
              </section>
            )}
          </section>
          <section className="lm-card lm-section">
            <h2>Recent audit activity</h2>
            {result.data.audit.map((a) => (
              <div className="lm-list-item" key={a.id}>
                <strong>{label(a.action)}</strong>
                {a.detail && <p>{a.detail}</p>}
                <small>{date(a.created_at)}</small>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}
