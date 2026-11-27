"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  date,
  label,
  type Agreement,
  type Case,
  type Conversation,
  type Wakeel,
} from "@/lib/platform";
import { useSession } from "./session";
import {
  CardLink,
  Field,
  Form,
  Heading,
  More,
  State,
  text,
  useData,
} from "./ui";
import { Breadcrumbs } from "./workflow-ui";

export function Cases({
  id,
  newAgreement,
  create = false,
}: {
  id?: string;
  newAgreement?: string;
  create?: boolean;
}) {
  const { user } = useSession(),
    router = useRouter();
  const list = useData<Case[]>(!id && !create ? "/cases" : null);
  const record = useData<Case>(id ? "/cases/" + id : null);
  const c = record.data;
  const wakeels = useData<Wakeel[]>(
    (create && !newAgreement) || (c && user?.id === c.user_id)
      ? "/wakeels"
      : null,
  );
  const agreements = useData<Agreement[]>(id ? "/agreements" : null);
  const [tab, setTab] = useState("Overview"),
    [notice, setNotice] = useState("");
  const manager = c && user?.id === (c.wakeel_id || c.user_id);
  const linked = new Set(c?.agreements?.map((a) => a.id));
  const candidates = agreements.data?.filter(
    (a) => a.status !== "DRAFT" && !linked.has(a.id),
  );
  if (create || newAgreement)
    return (
      <>
        <Breadcrumbs section="cases" title="Open a case" />
        <Heading title="Open a case">
          <p>
            Cases track legal work independently. Link an agreement whenever it
            is relevant.
          </p>
        </Heading>
        <Form
          className="lm-card"
          submit="Create case"
          onSubmit={async (f) => {
            const result = await api<Case>("/cases", {
              agreement_id: newAgreement || null,
              wakeel_id: text(f, "wakeel_id") || null,
              title: text(f, "title"),
              description: text(f, "description"),
              important_date: text(f, "important_date") || null,
            });
            router.push("/cases/" + result.id);
          }}
        >
          <Field
            name="title"
            label="Case title"
            minLength={3}
            maxLength={180}
          />
          <Field
            name="description"
            label="Case details"
            rows={5}
            minLength={5}
          />
          <Field
            name="important_date"
            label="Hearing or important date"
            type="date"
            required={false}
          />
          {!newAgreement && (
            <label className="lm-field">
              Assign a Wakeel (optional)
              <select name="wakeel_id">
                <option value="">Choose later</option>
                {wakeels.data?.map((w) => (
                  <option key={w.user_id} value={w.user_id}>
                    {w.name} · {w.specialization}
                  </option>
                ))}
              </select>
            </label>
          )}
          <State error={wakeels.error} />
        </Form>
      </>
    );
  if (!id)
    return (
      <>
        <Heading title="Your cases">
          <p>Manage legal work, documents, hearings, and related agreements.</p>
          {user?.role === "user" && (
            <Link className="lm-button" href="/cases/new">
              Open a case
            </Link>
          )}
        </Heading>
        <State error={list.error} loading={!list.data} />
        <More {...list} />
        <div className="lm-stack">
          {list.data?.map((row) => (
            <CardLink
              key={row.id}
              href={"/cases/" + row.id}
              title={row.title}
              status={row.status}
              description={
                row.important_date
                  ? "Next date · " + row.important_date
                  : "No date scheduled"
              }
            />
          ))}
        </div>
        {list.data?.length === 0 && (
          <p className="lm-empty">
            Your cases will appear here. An agreement is optional.
          </p>
        )}
      </>
    );
  return (
    <>
      <Breadcrumbs section="cases" title={c?.title} />
      <State error={record.error} loading={!c} />
      {c && (
        <>
          <Heading title={c.title}>
            <span className="lm-badge">{label(c.status)}</span>
            <p>
              {c.important_date
                ? "Next date · " + c.important_date
                : "No hearing date scheduled"}
            </p>
          </Heading>
          <div className="lm-tabs" role="tablist" aria-label="Case details">
            {[
              "Overview",
              "Documents",
              "Timeline",
              "Agreements",
              "Schedule",
            ].map((name) => (
              <button
                key={name}
                role="tab"
                aria-selected={tab === name}
                aria-controls="case-panel"
                id={"tab-" + name}
                className={tab === name ? "active" : ""}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <section
            className="lm-card"
            id="case-panel"
            role="tabpanel"
            aria-labelledby={"tab-" + tab}
          >
            {tab === "Overview" && (
              <>
                <h2>Case overview</h2>
                <p className="lm-prose">{c.description}</p>
                <p>Client: {c.people?.[c.user_id] || "Client"}</p>
                <p>
                  Assigned Wakeel: {c.people?.[c.wakeel_id] || "Not assigned"}
                </p>
                {c.wakeel_id && (
                  <Form
                    submit="Open conversation"
                    onSubmit={async () => {
                      if (c.conversation_id) {
                        router.push("/messages/" + c.conversation_id);
                        return;
                      }
                      if (user?.role !== "user")
                        throw new Error(
                          "Ask the client to start a conversation from your profile.",
                        );
                      const thread = await api<Conversation>("/conversations", {
                        wakeel_id: c.wakeel_id,
                      });
                      router.push("/messages/" + thread.id);
                    }}
                  >
                    <p>
                      Discuss the requirements and next steps with the other
                      party.
                    </p>
                  </Form>
                )}
                {user?.id === c.user_id && !c.agreements?.length && (
                  <Form
                    submit="Assign Wakeel"
                    onSubmit={async (f) => {
                      await api("/cases/" + id + "/assignment", {
                        wakeel_id: text(f, "wakeel_id"),
                        reason: text(f, "reason"),
                      });
                      await record.reload();
                      setNotice("Assignment updated.");
                    }}
                  >
                    <label className="lm-field">
                      Verified Wakeel
                      <select
                        name="wakeel_id"
                        required
                        defaultValue={c.wakeel_id || ""}
                      >
                        <option value="">Select a Wakeel</option>
                        {wakeels.data?.map((w) => (
                          <option value={w.user_id} key={w.user_id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="reason"
                      label="Assignment reason"
                      minLength={5}
                    />
                  </Form>
                )}
                <UpdateForm
                  key={c.status + c.important_date}
                  c={c}
                  manager={Boolean(manager)}
                  onSaved={async () => {
                    await record.reload();
                    setNotice("Case update saved.");
                  }}
                />
              </>
            )}
            {tab === "Documents" && (
              <>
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
                    await record.reload();
                    setNotice("Document uploaded.");
                  }}
                >
                  <label className="lm-field">
                    PDF, PNG or JPEG · up to 5 MB
                    <input
                      type="file"
                      name="file"
                      required
                      accept=".pdf,.png,.jpg,.jpeg"
                    />
                  </label>
                </Form>
              </>
            )}
            {tab === "Timeline" && (
              <>
                <h2>Case activity</h2>
                {c.updates?.map((u) => (
                  <article className="lm-list-item" key={u.id}>
                    <p className="lm-prose">{u.note}</p>
                    <small>
                      {c.people?.[u.actor_id] || "Previous participant"} ·{" "}
                      {label(u.status)} · {date(u.created_at)}
                      {u.important_date && " · Scheduled " + u.important_date}
                    </small>
                  </article>
                ))}
              </>
            )}
            {tab === "Agreements" && (
              <>
                <h2>Related agreements</h2>
                <p>Ending an agreement does not close this case.</p>
                {c.agreements?.map((a) => (
                  <CardLink
                    key={a.id}
                    href={"/agreements/" + a.id}
                    title={a.title}
                    status={a.status}
                    description={
                      a.expires_on ? "Term ends " + a.expires_on : undefined
                    }
                  />
                ))}
                {!c.agreements?.length && <p>No agreements linked yet.</p>}
                {c.conversation_id && user?.id === c.wakeel_id && (
                  <Link
                    className="lm-button secondary"
                    href={
                      "/agreements/new/" + c.conversation_id + "?case=" + c.id
                    }
                  >
                    Prepare an agreement for this case
                  </Link>
                )}
                {c.wakeel_id && !!candidates?.length && (
                  <Form
                    submit="Link agreement"
                    onSubmit={async (f) => {
                      await api("/cases/" + id + "/agreements", {
                        agreement_id: text(f, "agreement_id"),
                      });
                      await record.reload();
                      setNotice("Agreement linked.");
                    }}
                  >
                    <label className="lm-field">
                      Agreement with this client and Wakeel
                      <select name="agreement_id" required>
                        <option value="">Select agreement</option>
                        {candidates.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title} · {label(a.status)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </Form>
                )}
              </>
            )}
            {tab === "Schedule" && (
              <>
                <h2>Hearings and important dates</h2>
                <p>{c.important_date || "No date scheduled."}</p>
                {c.updates
                  ?.filter((u) => u.important_date)
                  .map((u) => (
                    <p key={u.id}>
                      {u.important_date} · {u.note}
                    </p>
                  ))}
                {manager && (
                  <UpdateForm
                    key={c.status + c.important_date}
                    c={c}
                    manager
                    onSaved={async () => {
                      await record.reload();
                      setNotice("Schedule updated.");
                    }}
                  />
                )}
              </>
            )}
          </section>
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

function UpdateForm({
  c,
  manager,
  onSaved,
}: {
  c: Case;
  manager: boolean;
  onSaved: () => Promise<void>;
}) {
  return (
    <Form
      submit="Save case update"
      onSubmit={async (f) => {
        await api("/cases/" + c.id + "/updates", {
          note: text(f, "note"),
          status: text(f, "status") || c.status,
          important_date: manager
            ? text(f, "important_date") || null
            : c.important_date,
        });
        await onSaved();
      }}
    >
      <Field
        name="note"
        label="Update or reason for change"
        rows={3}
        minLength={3}
      />
      {manager && (
        <>
          <label className="lm-field">
            Case status
            <select name="status" defaultValue={c.status}>
              {[c.status, ...(c.allowed_statuses || [])].map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </label>
          <Field
            name="important_date"
            label="Hearing or important date"
            type="date"
            value={c.important_date || ""}
            required={false}
          />
        </>
      )}
    </Form>
  );
}
export function CaseWizard(_props: { relationshipId?: string; caseId?: string }) { return null; }
export function CaseDetail(_props: { id: string }) { return null; }
