"use client";
/** Engagement workspaces: the list ("My Wakeels" / "My clients") and one shared workspace. */
import Link from "next/link";
import { useState } from "react";
import {
  api,
  date,
  day,
  money,
  relative,
  title as titleCase,
  type Relationship,
} from "@/lib/platform";
import { useSession } from "./session";
import { Icon } from "./icons";
import { DocumentList, RatingDialog, UploadDialog } from "./documents-ui";
import { Thread } from "./thread";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataState,
  EmptyState,
  KeyValue,
  Menu,
  More,
  PageHeader,
  PageSkeleton,
  Stars,
  Stat,
  StatusBadge,
  Tabs,
  Timeline,
  useAction,
  useData,
  useTab,
  useToast,
} from "./ui";

const RATING_CRITERIA: [string, string][] = [
  ["professionalism", "Professionalism"],
  ["legal_knowledge", "Legal knowledge"],
  ["communication", "Communication"],
  ["timeliness", "Timeliness"],
  ["fee_transparency", "Fee transparency"],
  ["satisfaction", "Satisfaction"],
];
const COMMUNICATION: Record<string, string> = {
  chat: "LegalMind chat",
  phone: "Phone call",
  video: "Video call",
  in_person: "In person",
  email: "Email",
};

export function Workspaces() {
  const { user } = useSession();
  const wakeel = user?.role === "wakeel";
  const [filter, setFilter] = useState<"open" | "ENDED">("open");
  const list = useData<Relationship[]>("/relationships?status=" + filter);
  return (
    <>
      <PageHeader
        title={wakeel ? "My clients" : "My Wakeels"}
        subtitle="Each engagement has its own workspace for messages, cases, agreements and documents."
        actions={
          wakeel ? (
            <Button href="/hiring" variant="secondary" icon="handshake">Hiring requests</Button>
          ) : (
            <Button href="/wakeels" icon="search">Find a Wakeel</Button>
          )
        }
      />
      <div className="lm-toolbar">
        <div className="lm-segmented" role="group" aria-label="Filter engagements">
          <button type="button" aria-pressed={filter === "open"} onClick={() => setFilter("open")}>Active</button>
          <button type="button" aria-pressed={filter === "ENDED"} onClick={() => setFilter("ENDED")}>Ended</button>
        </div>
      </div>
      <DataState
        result={list}
        skeleton={
          <div className="lm-grid">
            {[0, 1, 2].map((i) => <span key={i} className="lm-skeleton block" style={{ height: 150 }} />)}
          </div>
        }
        empty={
          <div className="lm-card">
            <EmptyState
              icon="users"
              title={filter === "open" ? (wakeel ? "No active clients yet" : "You are not working with a Wakeel yet") : "No ended engagements"}
              action={
                filter !== "open" ? undefined : wakeel ? (
                  <Button href="/hiring" icon="handshake">View hiring requests</Button>
                ) : (
                  <Button href="/wakeels" icon="search">Find a Wakeel</Button>
                )
              }
            >
              {filter !== "open"
                ? "Engagements that have ended stay here with their full history."
                : wakeel
                  ? "Accept a hiring request to open a shared workspace with that client."
                  : "Send a hiring request to a verified Wakeel. Once accepted, your shared workspace appears here."}
            </EmptyState>
          </div>
        }
      >
        {(rows) => (
          <>
            <div className="lm-grid lm-stagger">
              {rows.map((row) => (
                <Link className="lm-card" key={row.id} href={"/workspaces/" + row.id}>
                  <article className="lm-wakeel-card">
                    <div className="lm-wakeel-head">
                      <Avatar name={row.peer_name || "?"} />
                      <div className="lm-grow">
                        <h2>{row.peer_name}</h2>
                        <p className="lm-small lm-muted">
                          {[wakeel ? "" : row.specialization, row.peer_city].filter(Boolean).join(" · ") || (wakeel ? "Client" : "Wakeel")}
                        </p>
                      </div>
                      <StatusBadge status={row.status} />
                    </div>
                    <div className="lm-wakeel-foot">
                      <span className="lm-small lm-muted">
                        {row.open_cases || 0} open case{row.open_cases === 1 ? "" : "s"}
                      </span>
                      <span className="lm-tiny lm-subtle">
                        {row.ended_at ? "Ended " + day(row.ended_at) : "Since " + day(row.created_at)}
                      </span>
                    </div>
                  </article>
                </Link>
              ))}
            </div>
            <More {...list} />
          </>
        )}
      </DataState>
    </>
  );
}

const TABS = ["overview", "chat", "cases", "agreements", "documents", "activity", "financials", "details"];

export function Workspace({ id }: { id: string }) {
  const { user } = useSession();
  const toast = useToast();
  const result = useData<Relationship>("/relationships/" + id);
  const [tab, setTab] = useTab(TABS);
  const { busy, run } = useAction();
  const [dialog, setDialog] = useState<"end" | "confirm" | "rate" | "upload" | null>(null);
  const act = async (action: string, reason = "") => {
    await api("/relationships/" + id + "/actions", { action, reason });
    await result.reload();
  };
  return (
    <DataState result={result} skeleton={<PageSkeleton />}>
      {(w) => {
        const wakeel = user?.id === w.wakeel_id;
        const peerId = wakeel ? w.user_id : w.wakeel_id;
        const peer = w.people?.[peerId] || "";
        const active = w.status === "ACTIVE";
        const ending = w.status === "TERMINATION_REQUESTED" || w.status === "UNDER_REVIEW";
        const can = (name: string) => w.actions?.includes(name);
        const cases = w.cases || [];
        const agreements = w.agreements || [];
        const documents = w.documents || [];
        const timeline = w.timeline || [];
        const summary = w.summary;
        const financial = Object.entries(summary?.financial || {});
        const requester = w.termination_requested_by ? w.people?.[w.termination_requested_by] : "";
        const mine = w.termination_requested_by === user?.id;
        const activity = (limit?: number) => (
          <Timeline
            items={(limit ? timeline.slice(0, limit) : timeline).map((t) => ({
              id: t.id,
              title: t.href && !t.href.startsWith("/workspaces/") ? <Link href={t.href}>{t.summary}</Link> : t.summary,
              meta: `${w.people?.[t.actor_id] || "System"} · ${relative(t.created_at)}`,
              icon: "activity" as const,
            }))}
          />
        );
        const caseRows = (rows: typeof cases) => (
          <div className="lm-table-wrap">
            <table className="lm-table responsive">
              <thead>
                <tr><th>Case</th><th>Category</th><th>Status</th><th className="num">Fee</th><th>Updated</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Case"><Link className="lm-row-link" href={"/cases/" + c.id}>{c.title}</Link></td>
                    <td data-label="Category">{c.category || "—"}</td>
                    <td data-label="Status"><StatusBadge status={c.status} /></td>
                    <td data-label="Fee" className="num">
                      {c.agreed_fee != null ? money(c.agreed_fee, c.currency) : c.proposed_fee != null ? (
                        <span className="lm-subtle">{money(c.proposed_fee, c.currency)} proposed</span>
                      ) : "—"}
                    </td>
                    <td data-label="Updated"><span className="lm-subtle">{c.updated_at ? relative(c.updated_at) : "—"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        const newCase = active && <Button size="small" icon="plus" href={"/cases/new/" + w.id}>New case</Button>;
        return (
          <>
            <PageHeader
              title={peer}
              breadcrumbs={[{ label: wakeel ? "My clients" : "My Wakeels", href: "/workspaces" }, { label: peer }]}
              badge={<StatusBadge status={w.status} />}
              subtitle={`${wakeel ? "Client" : "Wakeel"} · engagement started ${day(w.created_at)}${w.ended_at ? " · ended " + day(w.ended_at) : ""}`}
              actions={
                <>
                  <Button variant="secondary" icon="message" onClick={() => setTab("chat")}>Send message</Button>
                  {active ? (
                    <>
                      <Menu
                        label="New agreement"
                        trigger={<span className="lm-button secondary"><Icon name="scroll" size={17} />New agreement<Icon name="chevronDown" size={15} /></span>}
                      >
                        <Link
                          className="lm-menu-item"
                          role="menuitem"
                          href={(wakeel ? "/agreements/new/" : "/agreements/request/") + w.conversation_id}
                        >
                          <Icon name="handshake" size={16} />
                          {wakeel ? "Service agreement" : "Request service agreement"}
                        </Link>
                        <Link className="lm-menu-item" role="menuitem" href={"/agreements/create/" + w.id}>
                          <Icon name="users" size={16} /> Multi-party agreement
                        </Link>
                      </Menu>
                      <Button icon="plus" href={"/cases/new/" + w.id}>New case</Button>
                    </>
                  ) : (
                    <>
                      <Button variant="secondary" icon="scroll" disabled title="Available only in an active engagement">New agreement</Button>
                      <Button icon="plus" disabled title="Available only in an active engagement">New case</Button>
                    </>
                  )}
                  {can("request_termination") && (
                    <Button variant="danger" onClick={() => setDialog("end")}>End engagement</Button>
                  )}
                </>
              }
            />
            <Tabs
              label="Workspace sections"
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "overview", label: "Overview" },
                { id: "chat", label: "General chat" },
                { id: "cases", label: "Cases", count: cases.length },
                { id: "agreements", label: "Agreements", count: agreements.length },
                { id: "documents", label: "Documents", count: documents.length },
                { id: "activity", label: "Activity" },
                { id: "financials", label: "Financials" },
                { id: "details", label: "Details" },
              ]}
            />
            <div className="lm-tab-panel" role="tabpanel" key={tab}>
              {tab === "overview" && (
                <div className="lm-stack loose">
                  {ending && summary && (
                    <Card title={mine ? "You asked to end this engagement" : `${requester} asked to end this engagement`}>
                      <div className="lm-stack">
                        <KeyValue
                          items={[
                            ["Requested", w.termination_requested_at ? date(w.termination_requested_at) : null],
                            ["Reason", <span key="r" className="lm-prose">{w.termination_reason}</span>],
                            ["Review note", w.termination_note],
                            ["Status", <StatusBadge key="s" status={w.status} />],
                          ]}
                        />
                        <div>
                          <h3>Before the engagement ends</h3>
                          <ul className="lm-checklist" style={{ marginTop: 6 }}>
                            <li>
                              <Icon name={summary.open_cases.length ? "alert" : "checkCircle"} size={15} />
                              <span>
                                {summary.open_cases.length
                                  ? `${summary.open_cases.length} case${summary.open_cases.length === 1 ? " is" : "s are"} still open and must be completed, closed or cancelled first:`
                                  : "No open cases remain."}
                                {summary.open_cases.map((c) => (
                                  <span key={c.id} style={{ display: "block" }}>
                                    <Link href={"/cases/" + c.id}>{c.title}</Link>{" "}
                                    <span className="lm-subtle">({titleCase(c.status)})</span>
                                  </span>
                                ))}
                              </span>
                            </li>
                            <li>
                              <Icon name={summary.pending_payments ? "alert" : "checkCircle"} size={15} />
                              {summary.pending_payments
                                ? `${summary.pending_payments} reported payment${summary.pending_payments === 1 ? "" : "s"} await the Wakeel's confirmation.`
                                : "No payments are awaiting confirmation."}
                            </li>
                            <li>
                              <Icon name={financial.some(([, f]) => f.outstanding > 0) ? "alert" : "checkCircle"} size={15} />
                              {financial.some(([, f]) => f.outstanding > 0)
                                ? "Outstanding balance: " + financial.filter(([, f]) => f.outstanding > 0).map(([cur, f]) => money(f.outstanding, cur)).join(", ")
                                : "No outstanding balance on agreed fees."}
                            </li>
                            <li>
                              <Icon name="info" size={15} />
                              Signed agreements are not terminated automatically, and all history is preserved.
                            </li>
                          </ul>
                        </div>
                        <div className="lm-form-actions">
                          {can("withdraw_termination") && (
                            <Button variant="secondary" busy={busy === "withdraw"} onClick={() => void run("withdraw", () => act("withdraw_termination"), "Termination request withdrawn.")}>
                              Withdraw request
                            </Button>
                          )}
                          {can("review_termination") && (
                            <Button variant="secondary" busy={busy === "review"} onClick={() => void run("review", () => act("review_termination"), "Marked as under review.")}>
                              Mark as under review
                            </Button>
                          )}
                          {can("confirm_termination") && (
                            <Button variant="danger-solid" onClick={() => setDialog("confirm")}>End engagement</Button>
                          )}
                        </div>
                        {mine && !can("confirm_termination") && (
                          <p className="lm-tiny lm-subtle">
                            {peer} has been asked to confirm. If there is no response within 7 days you can end the engagement yourself.
                          </p>
                        )}
                      </div>
                    </Card>
                  )}
                  {w.status === "ENDED" && (
                    <Alert
                      tone="neutral"
                      title={`This engagement ended on ${day(w.ended_at)}`}
                      action={w.can_rate ? <Button size="small" icon="star" onClick={() => setDialog("rate")}>Rate this engagement</Button> : undefined}
                    >
                      Messages, cases, agreements and documents remain available as a record.
                      {!wakeel && " To work together again, send a new hiring request."}
                    </Alert>
                  )}
                  {w.rating && (
                    <Card title={wakeel ? "Client's rating of this engagement" : "Your rating"}>
                      <div className="lm-stack tight">
                        <div className="lm-row"><Stars value={w.rating.overall} /><span className="lm-strong">{w.rating.overall} / 5 overall</span></div>
                        <KeyValue items={RATING_CRITERIA.map(([key, label]) => [label, w.rating!.scores[key] ? `${w.rating!.scores[key]} / 5` : null])} />
                        {w.rating.body && <p className="lm-prose">{w.rating.body}</p>}
                      </div>
                    </Card>
                  )}
                  <div className="lm-stats">
                    <Stat label="Open cases" icon="briefcase" value={summary?.open_cases.length ?? 0} hint={`${summary?.case_count ?? 0} in total`} />
                    <Stat label="Agreements" icon="scroll" value={agreements.length} />
                    <Stat label="Documents" icon="folder" value={documents.length} />
                    {financial.length ? (
                      financial.map(([cur, f]) => (
                        <Stat key={cur} label={`Outstanding (${cur})`} icon="money" value={money(f.outstanding, cur)} hint={`${money(f.paid, cur)} paid of ${money(f.agreed, cur)}`} attention={f.outstanding > 0} />
                      ))
                    ) : (
                      <Stat label="Outstanding" icon="money" value="—" hint="No agreed fees yet" />
                    )}
                  </div>
                  <div className="lm-split">
                    <Card title="Recent cases" flush actions={<button className="lm-link lm-small" onClick={() => setTab("cases")}>All cases</button>}>
                      {cases.length ? caseRows(cases.slice(0, 5)) : (
                        <EmptyState icon="briefcase" title="No cases yet" action={newCase || undefined}>
                          A case is one legal matter with its own terms, fee, discussion and documents.
                        </EmptyState>
                      )}
                    </Card>
                    <Card title="Latest activity" actions={<button className="lm-link lm-small" onClick={() => setTab("activity")}>View all</button>}>
                      {timeline.length ? activity(5) : <EmptyState icon="activity" title="No activity yet" />}
                    </Card>
                  </div>
                </div>
              )}
              {tab === "chat" && (
                <div className="lm-stack tight">
                  <p className="lm-small lm-subtle">
                    General conversation for this engagement. Each case has its own separate discussion inside the case.
                  </p>
                  <div className="lm-card lm-chat-card">
                    <Thread source={"/conversations/" + w.conversation_id} />
                  </div>
                </div>
              )}
              {tab === "cases" && (
                <Card title="Cases" flush actions={newCase}>
                  {cases.length ? caseRows(cases) : (
                    <EmptyState icon="briefcase" title="No cases in this engagement yet" action={newCase || undefined}>
                      Either of you can propose a case. It becomes active once the other party accepts its terms and fee.
                    </EmptyState>
                  )}
                </Card>
              )}
              {tab === "agreements" && (
                <Card title="Agreements" flush>
                  {agreements.length ? (
                    <div className="lm-table-wrap">
                      <table className="lm-table responsive">
                        <thead><tr><th>Agreement</th><th>Type</th><th>Status</th><th>Updated</th></tr></thead>
                        <tbody>
                          {agreements.map((a) => (
                            <tr key={a.id}>
                              <td data-label="Agreement"><Link className="lm-row-link" href={"/agreements/" + a.id}>{a.title}</Link></td>
                              <td data-label="Type"><Badge plain>{a.kind === "multi_party" ? "Multi-party" : "Service"}</Badge></td>
                              <td data-label="Status"><StatusBadge status={a.status} /></td>
                              <td data-label="Updated"><span className="lm-subtle">{a.updated_at ? relative(a.updated_at) : "—"}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState icon="scroll" title="No agreements yet">
                      Service agreements between you, and multi-party agreements linked to this workspace, appear here.
                    </EmptyState>
                  )}
                </Card>
              )}
              {tab === "documents" && (
                <Card
                  title="Documents"
                  flush
                  actions={w.status !== "ENDED" && <Button size="small" variant="secondary" icon="upload" onClick={() => setDialog("upload")}>Upload document</Button>}
                >
                  <DocumentList documents={documents} people={w.people} showContext emptyText="No documents in this workspace yet." />
                </Card>
              )}
              {tab === "activity" && (
                <Card title="Activity timeline">
                  {timeline.length ? activity() : <EmptyState icon="activity" title="No activity yet" />}
                </Card>
              )}
              {tab === "financials" && (
                <div className="lm-stack">
                  <Alert tone="info">Payments count only after the Wakeel confirms them.</Alert>
                  <Card title="Summary" flush>
                    {financial.length ? (
                      <div className="lm-table-wrap">
                        <table className="lm-table responsive">
                          <thead><tr><th>Currency</th><th className="num">Agreed fees</th><th className="num">Paid (confirmed)</th><th className="num">Outstanding</th></tr></thead>
                          <tbody>
                            {financial.map(([cur, f]) => (
                              <tr key={cur}>
                                <td data-label="Currency">{cur}</td>
                                <td data-label="Agreed fees" className="num">{money(f.agreed, cur)}</td>
                                <td data-label="Paid (confirmed)" className="num">{money(f.paid, cur)}</td>
                                <td data-label="Outstanding" className="num"><span className="lm-strong">{money(f.outstanding, cur)}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <EmptyState icon="money" title="No agreed fees yet">Totals appear once a case fee has been agreed.</EmptyState>
                    )}
                  </Card>
                  {cases.length > 0 && (
                    <Card title="By case" flush>
                      <div className="lm-table-wrap">
                        <table className="lm-table responsive">
                          <thead><tr><th>Case</th><th>Fee type</th><th className="num">Agreed fee</th><th>Payment</th></tr></thead>
                          <tbody>
                            {cases.map((c) => (
                              <tr key={c.id}>
                                <td data-label="Case"><Link className="lm-row-link" href={"/cases/" + c.id + "#finance"}>{c.title}</Link></td>
                                <td data-label="Fee type">{titleCase(c.fee_type || "FIXED")}</td>
                                <td data-label="Agreed fee" className="num">{c.agreed_fee != null ? money(c.agreed_fee, c.currency) : "Not agreed"}</td>
                                <td data-label="Payment">{c.agreed_fee != null ? <StatusBadge status={c.payment_status || "UNPAID"} /> : "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  )}
                </div>
              )}
              {tab === "details" && (
                <div className="lm-cols-2">
                  <Card title="Engagement">
                    <KeyValue
                      items={[
                        ["Client", w.people?.[w.user_id]],
                        ["Wakeel", <Link key="w" href={"/wakeels/" + w.wakeel_id}>{w.people?.[w.wakeel_id]}</Link>],
                        ["Status", <StatusBadge key="s" status={w.status} />],
                        ["Started", date(w.created_at)],
                        ["Ended", w.ended_at ? date(w.ended_at) : null],
                        ["Termination reason", w.status === "ENDED" ? w.termination_reason : null],
                      ]}
                    />
                  </Card>
                  <Card
                    title="Original hiring request"
                    actions={w.hiring_request && <Link className="lm-small" href={"/hiring/" + w.hiring_request.id}>Open request</Link>}
                  >
                    {w.hiring_request ? (
                      <KeyValue
                        items={[
                          ["Category", w.hiring_request.category],
                          ["Requirements", <span key="q" className="lm-prose">{w.hiring_request.requirements}</span>],
                          ["Description", <span key="d" className="lm-prose">{w.hiring_request.description}</span>],
                          ["Communication", COMMUNICATION[w.hiring_request.communication] || w.hiring_request.communication],
                          ["Proposed budget", money(w.hiring_request.budget)],
                          ["Notes", w.hiring_request.notes],
                        ]}
                      />
                    ) : (
                      <EmptyState title="No hiring request on record" />
                    )}
                  </Card>
                </div>
              )}
            </div>
            <ConfirmDialog
              open={dialog === "end"}
              onClose={() => setDialog(null)}
              title="End this professional engagement?"
              confirmLabel="Request to end engagement"
              danger
              reason={{ label: "Reason for ending", required: true, minLength: 10, placeholder: `${peer} will see this reason.` }}
              onConfirm={async (reason) => {
                await act("request_termination", reason);
                toast.success(`${peer} was asked to confirm.`);
                setTab("overview");
              }}
            >
              <ul className="lm-checklist">
                <li><Icon name="info" size={15} />{peer} reviews and confirms the request before the engagement ends.</li>
                <li><Icon name="info" size={15} />Open cases must be completed, closed or cancelled first. Nothing is closed silently.</li>
                <li><Icon name="info" size={15} />Signed agreements are not terminated automatically.</li>
                <li><Icon name="info" size={15} />Messages, cases, documents and fee history are preserved.</li>
              </ul>
            </ConfirmDialog>
            <ConfirmDialog
              open={dialog === "confirm"}
              onClose={() => setDialog(null)}
              title="End the engagement now?"
              confirmLabel="End engagement"
              danger
              reason={{ label: "Closing note" }}
              onConfirm={async (reason) => {
                await act("confirm_termination", reason);
                toast.success("The engagement has ended.");
              }}
            >
              The workspace becomes read-only and its history is kept. This cannot be undone; working together again
              requires a new hiring request.
            </ConfirmDialog>
            <RatingDialog
              open={dialog === "rate"}
              onClose={() => setDialog(null)}
              title={`Rate your engagement with ${peer}`}
              description="This is your overall rating of the engagement, separate from ratings of individual cases."
              criteria={RATING_CRITERIA}
              onSubmit={async (rating) => {
                await api("/relationships/" + id + "/rating", rating);
                await result.reload();
              }}
            />
            <UploadDialog
              open={dialog === "upload"}
              onClose={() => setDialog(null)}
              path={"/relationships/" + id + "/documents"}
              onDone={() => void result.reload()}
            />
          </>
        );
      }}
    </DataState>
  );
}
