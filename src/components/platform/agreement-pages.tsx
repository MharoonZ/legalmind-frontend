"use client";
import Link from "next/link";
import { useState } from "react";
import { AgreementWizard } from "./agreement-wizard";
import { Breadcrumbs } from "./workflow-ui";
import {
  api,
  date,
  label,
  type Agreement,
  type Preparation,
  type Terms,
  type Version,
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

export const termFields: [keyof Terms, string][] = [
  ["title", "Contract title"],
  ["description", "Description and purpose"],
  ["scope", "Scope of work"],
  ["deliverables", "Deliverables"],
  ["fees", "Fees"],
  ["currency", "Currency"],
  ["payment_terms", "Payment terms"],
  ["start_date", "Start date"],
  ["completion_date", "Completion date"],
  ["user_responsibilities", "User responsibilities"],
  ["wakeel_responsibilities", "Wakeel responsibilities"],
  ["conditions", "Conditions and obligations"],
  ["required_documents", "Required documents"],
  ["other_terms", "Other terms"],
];
export function TermFields({ terms }: { terms?: Terms }) {
  return (
    <div className="lm-form-grid">
      {termFields.map(([name, title]) =>
        name === "currency" ? (
          <label key={name} className="lm-field">
            {title}
            <select name={name} defaultValue={terms?.currency || "PKR"}>
              <option>PKR</option>
              <option>USD</option>
            </select>
          </label>
        ) : (
          <Field
            key={name}
            name={name}
            label={title}
            value={terms?.[name]}
            type={
              name === "fees"
                ? "number"
                : name.endsWith("date")
                  ? "date"
                  : "text"
            }
            rows={
              [
                "title",
                "fees",
                "currency",
                "start_date",
                "completion_date",
              ].includes(name)
                ? undefined
                : 3
            }
            required={!["required_documents", "other_terms"].includes(name)}
          />
        ),
      )}
    </div>
  );
}
function parseTerms(data: FormData): Terms {
  return Object.fromEntries(
    termFields.map(([key]) => [key, text(data, key)]),
  ) as Terms;
}
function TermsView({ version }: { version: Version }) {
  return (
    <div className="lm-terms">
      <div className="lm-panel-heading">
        <h2>Version {version.number}</h2>
        <span>{date(version.created_at)}</span>
      </div>
      <dl>
        {termFields.map(([key, title]) => (
          <div key={key}>
            <dt>{title}</dt>
            <dd dir="auto">{version.terms[key] || "None specified"}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>Version fingerprint</summary>
        <code>{version.digest}</code>
      </details>
    </div>
  );
}
export function NewAgreement({
  conversationId,
  preparationId,
}: {
  conversationId: string;
  preparationId?: string;
}) {
  return (
    <AgreementWizard
      conversationId={conversationId}
      preparationId={preparationId}
    />
  );
}
export function Agreements() {
  const { user } = useSession(),
    agreements = useData<Agreement[]>("/agreements"),
    requests = useData<Preparation[]>("/preparations"),
    drafts = useData<{ conversation_id: string; terms: Partial<Terms> }[]>(
      user?.role === "wakeel" ? "/agreement-drafts" : null,
    );
  return (
    <>
      <Heading title="Your agreements">
        <p>
          Track preparation requests, review proposals, and manage signed work.
        </p>
      </Heading>
      {!!drafts.data?.length && (
        <section className="lm-card">
          <h2>Resume a draft</h2>
          {drafts.data.map((d) => (
            <p key={d.conversation_id}>
              <Link href={"/agreements/new/" + d.conversation_id}>
                {d.terms.title || "Untitled agreement"}
              </Link>
            </p>
          ))}
        </section>
      )}
      <h2>Preparation requests</h2>
      <State error={requests.error} loading={!requests.data} />
      <More {...requests} />
      <div className="lm-grid">
        {requests.data?.map((p) => (
          <article className="lm-card" key={p.id}>
            <span className="lm-badge">{label(p.status)}</span>
            <h2>{p.title}</h2>
            <p className="lm-prose">{p.requirements}</p>
            <Link href={"/messages/" + p.conversation_id}>
              Discuss requirements
            </Link>
            {user?.role === "wakeel" &&
              p.status === "PREPARATION_REQUESTED" && (
                <Form
                  submit="Respond to request"
                  onSubmit={async (f) => {
                    await api("/preparations/" + p.id + "/actions", {
                      action: text(f, "action"),
                      reason: text(f, "reason"),
                    });
                    await requests.reload();
                  }}
                >
                  <label className="lm-field">
                    Decision
                    <select name="action">
                      <option value="accept">Accept preparation</option>
                      <option value="decline">Decline preparation</option>
                    </select>
                  </label>
                  <Field name="reason" label="Reason" minLength={5} />
                </Form>
              )}
            {user?.role === "wakeel" &&
              ["PREPARATION_REQUESTED", "ACCEPTED"].includes(p.status) && (
                <Link
                  className="lm-button"
                  href={"/agreements/new/" + p.conversation_id + "/" + p.id}
                >
                  Prepare agreement
                </Link>
              )}
          </article>
        ))}
      </div>
      {requests.data?.length === 0 && (
        <p className="lm-note">
          Request preparation from a Wakeel conversation.
        </p>
      )}
      <h2 className="lm-section-title">Contracts and proposals</h2>
      <State error={agreements.error} loading={!agreements.data} />
      <More {...agreements} />
      <div className="lm-stack">
        {agreements.data?.map((a) => (
          <CardLink
            key={a.id}
            href={"/agreements/" + a.id}
            title={a.title}
            description={"Version " + a.current_version}
            status={a.status}
          />
        ))}
      </div>
      {agreements.data?.length === 0 && (
        <p className="lm-empty">Your Wakeel’s agreements will appear here.</p>
      )}
    </>
  );
}
export function AgreementDetail({ id }: { id: string }) {
  const { user } = useSession(),
    record = useData<Agreement>("/agreements/" + id);
  const [mode, setMode] = useState(""),
    [selected, setSelected] = useState<number | null>(null),
    [notice, setNotice] = useState("");
  const item = record.data,
    client = item?.user_id === user?.id,
    wakeel = item?.wakeel_id === user?.id;
  const version = item?.versions?.find(
    (v) => v.number === (selected ?? item.current_version),
  );
  async function action(name: string, extra: Record<string, unknown> = {}) {
    await api("/agreements/" + id + "/actions", {
      action: name,
      revision: item!.revision,
      ...extra,
    });
    setMode("");
    setSelected(null);
    await record.reload();
    setNotice("Your action was recorded.");
  }
  const actions: string[] = [];
  if (item) {
    const s = item.status;
    if (wakeel && s === "DRAFT") actions.push("send");
    if (client && s === "SENT") actions.push("review");
    if (
      client &&
      ["SENT", "UNDER_REVIEW", "NEGOTIATING", "AMENDMENT_PENDING"].includes(s)
    )
      actions.push("accept");
    if (
      client &&
      [
        "SENT",
        "UNDER_REVIEW",
        "NEGOTIATING",
        "SIGNING_PENDING",
        "AMENDMENT_PENDING",
      ].includes(s)
    )
      actions.push("request_changes", "decline");
    if (wakeel && s === "REVISION_REQUESTED") actions.push("reject_changes");
    if (
      wakeel &&
      [
        "DRAFT",
        "SENT",
        "UNDER_REVIEW",
        "REVISION_REQUESTED",
        "NEGOTIATING",
        "SIGNING_PENDING",
        "AMENDMENT_PENDING",
      ].includes(s)
    )
      actions.push("revise", "withdraw");
    if (
      s === "SIGNING_PENDING" &&
      !item.acceptances?.some(
        (a) =>
          a.version === item.current_version &&
          a.user_id === user?.id &&
          a.kind === "signature",
      )
    )
      actions.push("sign");
    if (wakeel && s === "ACTIVE") actions.push("amend");
    if (s === "ACTIVE") actions.push("request_closure", "request_termination");
    if (
      s === "TERMINATION_PENDING" &&
      !item.acceptances?.some(
        (a) =>
          a.kind === "termination" &&
          a.version === item.active_version &&
          a.user_id === user?.id,
      )
    )
      actions.push("confirm_termination");
    if (
      [
        "COMPLETED",
        "CANCELLED",
        "TERMINATED",
        "EXPIRED",
        "WITHDRAWN",
        "DECLINED",
      ].includes(s)
    )
      actions.push("archive");
    if (
      s === "CLOSURE_REQUESTED" &&
      !item.acceptances?.some(
        (a) =>
          a.kind === "completion" &&
          a.version === item.active_version &&
          a.user_id === user?.id,
      )
    )
      actions.push("confirm_closure");
    if (
      item.active_version &&
      [
        "ACTIVE",
        "CLOSURE_REQUESTED",
        "AMENDMENT_PENDING",
        "SIGNING_PENDING",
      ].includes(s)
    )
      actions.push("dispute");
  }
  return (
    <>
      <Breadcrumbs section="agreements" title={item?.title} />
      <State error={record.error} loading={!item} />
      {item && (
        <>
          <Heading title={item.title}>
            <span className="lm-badge">{label(item.status)}</span>
            <p>
              Version {item.current_version}
              {item.active_version
                ? " · Active version " + item.active_version
                : ""}
            </p>
          </Heading>
          {notice && (
            <p className="lm-banner" role="status">
              {notice}
            </p>
          )}
          <div className="lm-detail-grid">
            <section className="lm-card">
              <label className="lm-field">
                Version history
                <select
                  value={selected ?? item.current_version}
                  onChange={(e) => setSelected(Number(e.target.value))}
                >
                  {item.versions?.map((v) => (
                    <option key={v.number} value={v.number}>
                      Version {v.number}
                      {v.number === item.active_version ? " · Active" : ""}
                    </option>
                  ))}
                </select>
              </label>
              {version && <TermsView version={version} />}
              {version && version.number > 1 && (
                <details className="lm-version-diff">
                  <summary>Changes from the previous version</summary>
                  {termFields
                    .filter(
                      ([key]) =>
                        item.versions?.find(
                          (v) => v.number === version.number - 1,
                        )?.terms[key] !== version.terms[key],
                    )
                    .map(([key, title]) => (
                      <div key={key}>
                        <strong>{title}</strong>
                        <p>
                          <del>
                            {item.versions?.find(
                              (v) => v.number === version.number - 1,
                            )?.terms[key] || "Not specified"}
                          </del>
                        </p>
                        <p>
                          <ins>{version.terms[key] || "Not specified"}</ins>
                        </p>
                      </div>
                    ))}
                </details>
              )}
            </section>
            <aside className="lm-stack">
              <section className="lm-card">
                <h2>Next steps</h2>
                {item.expires_on && <p>Signed term ends: {item.expires_on}</p>}
                {[
                  "TERMINATION_PENDING",
                  "TERMINATED",
                  "EXPIRED",
                  "ARCHIVED",
                ].includes(item.status) && (
                  <p>Related cases keep their own status.</p>
                )}
                <div className="lm-actions">
                  {actions.map((a) => (
                    <button
                      className="lm-button secondary"
                      key={a}
                      onClick={() => {
                        setSelected(null);
                        setMode(a);
                      }}
                    >
                      {label(a)}
                    </button>
                  ))}
                </div>
                {actions.length === 0 && (
                  <p>No action is needed from you at this stage.</p>
                )}
                <Link href={"/messages/" + item.conversation_id}>
                  Message the other party
                </Link>
                {mode && (
                  <Form
                    key={mode}
                    submit={"Confirm " + label(mode)}
                    onSubmit={async (f) => {
                      await action(mode, {
                        reason: text(f, "reason"),
                        ...(mode === "revise" || mode === "amend"
                          ? { terms: parseTerms(f) }
                          : {}),
                        ...(mode === "sign"
                          ? {
                              consent: f.get("consent") === "on",
                              signed_name: text(f, "signed_name"),
                              version_digest: item.versions?.find(
                                (v) => v.number === item.current_version,
                              )?.digest,
                            }
                          : {}),
                      });
                    }}
                  >
                    <h3>{label(mode)}</h3>
                    {[
                      "decline",
                      "request_changes",
                      "reject_changes",
                      "revise",
                      "amend",
                      "withdraw",
                      "dispute",
                      "request_termination",
                      "confirm_termination",
                      "archive",
                    ].includes(mode) && (
                      <Field
                        name="reason"
                        label="Reason or explanation"
                        rows={3}
                      />
                    )}
                    {(mode === "revise" || mode === "amend") && (
                      <TermFields
                        terms={
                          item.versions?.find(
                            (v) => v.number === item.current_version,
                          )?.terms
                        }
                      />
                    )}
                    {mode === "sign" && (
                      <>
                        <p>
                          You are accepting version {item.current_version}.
                          Review all its terms before signing.
                        </p>
                        <Field
                          label={"Type your full name: " + user?.name}
                          name="signed_name"
                        />
                        <label className="lm-check">
                          <input type="checkbox" name="consent" required />I
                          have read and agree to this version’s terms.
                        </label>
                      </>
                    )}
                    {[
                      "accept",
                      "send",
                      "confirm_closure",
                      "request_closure",
                    ].includes(mode) && (
                      <p>
                        {mode === "accept"
                          ? "The agreement will move to signing. Both parties must sign before it becomes active."
                          : mode.includes("closure")
                            ? "Confirm that the agreed work is complete. Both parties must confirm completion."
                            : "Send these terms to your client for review."}
                      </p>
                    )}
                  </Form>
                )}
              </section>
              <section className="lm-card">
                <h2>Approvals and signatures</h2>
                {item.acceptances?.map((a) => (
                  <div key={a.id} className="lm-list-item">
                    <strong>{a.signed_name}</strong>
                    <p>
                      {label(a.kind)} · Version {a.version}
                    </p>
                    <small>{date(a.created_at)}</small>
                  </div>
                ))}
                {!item.acceptances?.length && (
                  <p className="lm-note">No signatures yet.</p>
                )}
              </section>
              {!!item.cases?.length && (
                <section className="lm-card">
                  <h2>Related cases</h2>
                  {item.cases.map((c) => (
                    <CardLink
                      key={c.id}
                      href={"/cases/" + c.id}
                      title={c.title}
                      status={c.status}
                    />
                  ))}
                </section>
              )}
              {item.status !== "DRAFT" && (
                <Link
                  className="lm-button secondary"
                  href={"/cases/new/" + item.id}
                >
                  Open a related case
                </Link>
              )}
              {item.status === "COMPLETED" && (
                <section className="lm-card">
                  <h2>Review this engagement</h2>
                  <Form
                    submit="Submit review"
                    onSubmit={async (f) => {
                      await api("/reviews", {
                        agreement_id: id,
                        rating: Number(text(f, "rating")),
                        body: text(f, "body"),
                      });
                      setNotice("Your verified engagement review was saved.");
                    }}
                  >
                    <label className="lm-field">
                      Rating
                      <select name="rating">
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <Field label="Your review" name="body" rows={3} />
                  </Form>
                </section>
              )}
            </aside>
          </div>
          <section className="lm-card lm-section">
            <h2>Negotiation and status history</h2>
            {item.events?.map((e) => (
              <div key={e.id} className="lm-list-item">
                <strong>
                  {label(e.action)} · Version {e.version}
                </strong>
                <p>
                  {label(e.from_status)} → {label(e.to_status)}
                </p>
                {e.reason && <p className="lm-prose">{e.reason}</p>}
                <small>
                  {e.action === "expire"
                    ? "System"
                    : item.people?.[e.actor_id] || "Participant"}{" "}
                  · {date(e.created_at)}
                </small>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}
export { PreparationForm } from "./marketplace";
