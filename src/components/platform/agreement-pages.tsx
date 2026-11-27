"use client";
/** Agreements: list, two-party service agreement detail and preparation requests. */
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AgreementWizard } from "./agreement-wizard";
import {
  AcceptanceRecords,
  DocumentSheet,
  HistoryTimeline,
  MultiPartyDetail,
  SignDialog,
  VersionsPanel,
  termText,
  type AnyVersion,
  type Clause,
} from "./multiparty";
import {
  ApiError,
  api,
  day,
  relative,
  type Agreement,
  type Invitation,
  type Preparation,
  type Terms,
} from "@/lib/platform";
import { useSession } from "./session";
import { Icon } from "./icons";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardLink,
  ConfirmDialog,
  DataState,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Form,
  KeyValue,
  Menu,
  More,
  PageHeader,
  PageSkeleton,
  SearchInput,
  Stars,
  StatusBadge,
  Tabs,
  statusLabel,
  text,
  useAction,
  useData,
  useDebounced,
  useTab,
  useToast,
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
  ["user_responsibilities", "Client responsibilities"],
  ["wakeel_responsibilities", "Wakeel responsibilities"],
  ["conditions", "Conditions and obligations"],
  ["required_documents", "Required documents"],
  ["other_terms", "Other terms"],
];
/** Clauses of a service agreement as they appear in the document. */
export const SERVICE_CLAUSES: Clause[] = termFields.filter(
  ([key]) => key !== "title" && key !== "currency",
);
const SERVICE_META: Clause[] = [
  ["title", "Contract title"],
  ["currency", "Currency"],
];
const SHORT = ["title", "fees", "currency", "start_date", "completion_date"];
export function TermFields({ terms }: { terms?: Terms }) {
  return (
    <div className="lm-form-grid">
      {termFields.map(([name, title]) =>
        name === "currency" ? (
          <Field
            key={name}
            name={name}
            label={title}
            value={terms?.currency || "PKR"}
            options={["PKR", "USD"]}
          />
        ) : (
          <Field
            key={name}
            name={name}
            label={title}
            value={terms?.[name]}
            type={name === "fees" ? "number" : name.endsWith("date") ? "date" : "text"}
            rows={SHORT.includes(name) ? undefined : 3}
            maxLength={name === "title" ? 180 : 5000}
            minLength={name === "title" ? 3 : undefined}
            required={!["required_documents", "other_terms"].includes(name)}
            full={!SHORT.includes(name)}
          />
        ),
      )}
    </div>
  );
}
function parseTerms(data: FormData): Terms {
  return Object.fromEntries(termFields.map(([key]) => [key, text(data, key)])) as Terms;
}

export function NewAgreement({
  conversationId,
  preparationId,
}: {
  conversationId: string;
  preparationId?: string;
}) {
  return <AgreementWizard conversationId={conversationId} preparationId={preparationId} />;
}

export function PreparationForm({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const toast = useToast();
  return (
    <>
      <PageHeader
        title="Request an agreement"
        subtitle="Describe what you need. Your Wakeel prepares the agreement and sends it to you for review."
        breadcrumbs={[
          { label: "Agreements", href: "/agreements" },
          { label: "Request an agreement" },
        ]}
      />
      <Card>
        <Form
          submit="Send request"
          onCancel={() => router.push("/messages/" + conversationId)}
          onSubmit={async (form) => {
            await api<Preparation>("/preparations", {
              conversation_id: conversationId,
              title: text(form, "title"),
              requirements: text(form, "requirements"),
            });
            toast.success("Your request was sent to your Wakeel.");
            router.push("/agreements#requests");
          }}
        >
          <Field
            label="Request title"
            name="title"
            minLength={3}
            maxLength={180}
            placeholder="e.g. Tenancy agreement for my shop"
          />
          <Field
            label="Requirements and background"
            name="requirements"
            rows={7}
            minLength={10}
            maxLength={12000}
            hint="Who is involved, what should be agreed, key dates and amounts."
          />
        </Form>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ list */
const STATUS_FILTERS = [
  "DRAFT",
  "SENT",
  "UNDER_REVIEW",
  "REVISION_REQUESTED",
  "NEGOTIATING",
  "APPROVED",
  "SIGNING_PENDING",
  "PARTIALLY_SIGNED",
  "FULLY_SIGNED",
  "ACTIVE",
  "AMENDMENT_PENDING",
  "CLOSURE_REQUESTED",
  "TERMINATION_PENDING",
  "COMPLETED",
  "TERMINATED",
  "EXPIRED",
  "DECLINED",
  "WITHDRAWN",
  "DISPUTED",
  "ARCHIVED",
];
const LIST_TABS = ["agreements", "requests", "drafts"];
const PREPARATION_LABELS: Record<string, string> = {
  PREPARATION_REQUESTED: "PENDING",
  DRAFT: "IN_PROGRESS",
};
type DraftRow = { conversation_id: string; terms: Partial<Terms>; updated_at?: string };

export function Agreements() {
  const { user } = useSession();
  const toast = useToast();
  const wakeel = user?.role === "wakeel";
  const [tab, setTab] = useTab(LIST_TABS);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const q = useDebounced(search.trim());
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (kind) query.set("kind", kind);
  if (status) query.set("status", status);
  const agreements = useData<Agreement[]>(
    "/agreements" + (query.size ? "?" + query : ""),
  );
  const requests = useData<Preparation[]>("/preparations");
  const drafts = useData<DraftRow[]>(wakeel ? "/agreement-drafts" : null);
  const invitations = useData<Invitation[]>("/agreement-invitations");
  const [deciding, setDeciding] = useState<{ item: Preparation; action: "accept" | "decline" } | null>(
    null,
  );
  const filtered = Boolean(q || kind || status);
  const openRequests = requests.data?.filter((p) => p.status === "PREPARATION_REQUESTED").length;
  return (
    <>
      <PageHeader
        title="Agreements"
        subtitle="Service agreements with your Wakeel and multi-party agreements, with every version, approval and signature on record."
        actions={
          <Menu
            label="New agreement"
            trigger={
              <span className="lm-button">
                <Icon name="plus" size={17} />
                New agreement
                <Icon name="chevronDown" size={15} />
              </span>
            }
          >
            <Link className="lm-menu-item" role="menuitem" href="/agreements/create">
              <Icon name="users" size={16} />
              Multi-party agreement
            </Link>
            <Link className="lm-menu-item" role="menuitem" href="/workspaces">
              <Icon name="scroll" size={16} />
              Service agreement
            </Link>
            <div className="lm-menu-head">
              {wakeel
                ? "Open a client workspace to prepare a service agreement."
                : "Open a workspace to request a service agreement from your Wakeel."}
            </div>
          </Menu>
        }
      />
      {!!invitations.data?.length && (
        <div style={{ marginBottom: 16 }}>
          <Alert
            tone="info"
            title={
              invitations.data.length === 1
                ? "You have an agreement invitation"
                : `You have ${invitations.data.length} agreement invitations`
            }
            action={
              <Button size="small" href="/agreements/invitations">
                Review
              </Button>
            }
          >
            Accept an invitation to view the agreement and take part.
          </Alert>
        </div>
      )}
      <Tabs
        label="Agreement lists"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "agreements", label: "Agreements" },
          {
            id: "requests",
            label: wakeel ? "Preparation requests" : "Requests you sent",
            count: wakeel ? openRequests : undefined,
          },
          ...(wakeel
            ? [{ id: "drafts", label: "Saved drafts", count: drafts.data?.length }]
            : []),
        ]}
      />
      <div className="lm-tab-panel" key={tab} role="tabpanel">
        {tab === "agreements" && (
          <>
            <div className="lm-toolbar">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search by title or reference"
              />
              <div className="lm-segmented" role="group" aria-label="Agreement kind">
                {[
                  ["", "All"],
                  ["service", "Service"],
                  ["multi_party", "Multi-party"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={kind === value}
                    onClick={() => setKind(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <select
                className="lm-input"
                aria-label="Status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">All statuses</option>
                {STATUS_FILTERS.map((value) => (
                  <option key={value} value={value}>
                    {statusLabel(value)}
                  </option>
                ))}
              </select>
            </div>
            <Card flush>
              <DataState
                result={agreements}
                empty={
                  filtered ? (
                    <EmptyState icon="search" title="No agreements match these filters">
                      Try a different search or clear the filters.
                    </EmptyState>
                  ) : (
                    <EmptyState
                      icon="scroll"
                      title="No agreements yet"
                      action={
                        <Button href="/agreements/create" icon="plus">
                          New multi-party agreement
                        </Button>
                      }
                    >
                      {wakeel
                        ? "Agreements you prepare for clients, and agreements you are a party to, appear here."
                        : "Agreements your Wakeel sends you, and agreements you create with other parties, appear here."}
                    </EmptyState>
                  )
                }
              >
                {(rows) => (
                  <div className="lm-table-wrap">
                    <table className="lm-table responsive">
                      <thead>
                        <tr>
                          <th>Agreement</th>
                          <th>Type</th>
                          <th>Status</th>
                          <th>Version</th>
                          <th>Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr key={row.id}>
                            <td data-label="Agreement">
                              <Link className="lm-row-link" href={"/agreements/" + row.id}>
                                <span dir="auto" style={{ overflowWrap: "anywhere" }}>
                                  {row.title}
                                </span>
                              </Link>
                              {row.reference && (
                                <span className="lm-tiny lm-subtle" style={{ display: "block" }}>
                                  {row.reference}
                                </span>
                              )}
                            </td>
                            <td data-label="Type">
                              <span className="lm-small">
                                {row.kind === "multi_party" ? "Multi-party" : "Service"}
                                {row.category && row.category !== "Legal service agreement" && (
                                  <span className="lm-subtle"> · {row.category}</span>
                                )}
                              </span>
                            </td>
                            <td data-label="Status">
                              <StatusBadge status={row.status} />
                            </td>
                            <td data-label="Version" className="lm-num">
                              v{row.current_version}
                            </td>
                            <td data-label="Updated">
                              <span className="lm-small lm-muted">
                                {row.updated_at ? relative(row.updated_at) : "—"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </DataState>
              <More {...agreements} />
            </Card>
          </>
        )}
        {tab === "requests" && (
          <Card flush>
            <DataState
              result={requests}
              empty={
                <EmptyState icon="inbox" title="No preparation requests">
                  {wakeel
                    ? "When a client asks you to prepare an agreement, the request appears here."
                    : "Ask your Wakeel to prepare an agreement from your shared workspace or conversation."}
                </EmptyState>
              }
            >
              {(rows) => (
                <div className="lm-list">
                  {rows.map((p) => (
                    <div className="lm-list-item lm-ag-request" key={p.id}>
                      <div className="lm-list-main">
                        <span className="lm-row" style={{ gap: 8 }}>
                          <span className="lm-strong" dir="auto">
                            {p.title}
                          </span>
                          <StatusBadge status={PREPARATION_LABELS[p.status] || p.status} />
                        </span>
                        <p className="lm-small lm-muted lm-clamp-2" dir="auto">
                          {p.requirements}
                        </p>
                      </div>
                      <div className="lm-row">
                        <Button
                          variant="ghost"
                          size="small"
                          icon="message"
                          href={"/messages/" + p.conversation_id}
                        >
                          Discuss
                        </Button>
                        {wakeel && p.status === "PREPARATION_REQUESTED" && (
                          <>
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={() => setDeciding({ item: p, action: "decline" })}
                            >
                              Decline
                            </Button>
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={() => setDeciding({ item: p, action: "accept" })}
                            >
                              Accept
                            </Button>
                          </>
                        )}
                        {wakeel && ["PREPARATION_REQUESTED", "ACCEPTED"].includes(p.status) && (
                          <Button
                            size="small"
                            icon="pen"
                            href={"/agreements/new/" + p.conversation_id + "/" + p.id}
                          >
                            Prepare agreement
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DataState>
            <More {...requests} />
          </Card>
        )}
        {tab === "drafts" && wakeel && (
          <Card flush>
            <DataState
              result={drafts}
              empty={
                <EmptyState icon="pen" title="No saved drafts">
                  Service agreements you start are saved automatically and can be
                  resumed here until you create them.
                </EmptyState>
              }
            >
              {(rows) => (
                <div className="lm-list">
                  {rows.map((draft) => (
                    <CardLink
                      key={draft.conversation_id}
                      href={"/agreements/new/" + draft.conversation_id}
                      title={draft.terms.title || "Untitled agreement"}
                      description={
                        draft.updated_at ? "Saved " + relative(draft.updated_at) : "Private draft"
                      }
                    />
                  ))}
                </div>
              )}
            </DataState>
          </Card>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(deciding)}
        onClose={() => setDeciding(null)}
        title={
          deciding?.action === "accept"
            ? "Accept this preparation request?"
            : "Decline this preparation request?"
        }
        confirmLabel={deciding?.action === "accept" ? "Accept request" : "Decline request"}
        danger={deciding?.action === "decline"}
        reason={{
          label: deciding?.action === "accept" ? "Note for your client" : "Reason",
          required: true,
          placeholder:
            deciding?.action === "accept"
              ? "e.g. I will share a first draft this week."
              : undefined,
        }}
        onConfirm={async (reason) => {
          await api("/preparations/" + deciding!.item.id + "/actions", {
            action: deciding!.action,
            reason,
          });
          toast.success(
            deciding!.action === "accept" ? "Request accepted." : "Request declined.",
          );
          await requests.reload();
        }}
      >
        Your client is notified of your decision.
      </ConfirmDialog>
    </>
  );
}

/* --------------------------------------------------------- service detail */
type ServiceMode = {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  reason?: boolean;
};
const SERVICE_MODES: Record<string, ServiceMode> = {
  send: {
    title: "Send to your client?",
    text: "Your client is notified and can review, accept, request changes or decline these terms.",
    confirm: "Send for review",
  },
  accept: {
    title: "Accept these terms?",
    text: "The agreement moves to signing. It becomes active only after both of you sign this version.",
    confirm: "Accept terms",
  },
  decline: {
    title: "Decline this agreement?",
    text: "Your Wakeel is told why. If an earlier version is in effect, it stays in effect.",
    confirm: "Decline",
    danger: true,
    reason: true,
  },
  request_changes: {
    title: "Request changes",
    text: "Explain what should change. Your Wakeel can revise the terms or respond.",
    confirm: "Request changes",
    reason: true,
  },
  reject_changes: {
    title: "Keep the current terms?",
    text: "Explain why the requested changes cannot be made. The agreement returns to negotiation.",
    confirm: "Keep current terms",
    reason: true,
  },
  withdraw: {
    title: "Withdraw this proposal?",
    text: "The proposal is withdrawn. If an earlier version is in effect, it stays in effect.",
    confirm: "Withdraw",
    danger: true,
    reason: true,
  },
  request_closure: {
    title: "Confirm completion?",
    text: "You confirm that the agreed work is complete. The agreement completes when both of you confirm.",
    confirm: "Confirm completion",
  },
  confirm_closure: {
    title: "Confirm completion?",
    text: "You confirm that the agreed work is complete. The agreement completes when both of you confirm.",
    confirm: "Confirm completion",
  },
  request_termination: {
    title: "Request termination",
    text: "The agreement ends only if the other party confirms. Related cases keep their own status.",
    confirm: "Request termination",
    danger: true,
    reason: true,
  },
  confirm_termination: {
    title: "Confirm termination?",
    text: "This ends the agreement for both of you. Related cases keep their own status.",
    confirm: "Confirm termination",
    danger: true,
    reason: true,
  },
  dispute: {
    title: "Raise a dispute?",
    text: "The agreement is paused and an administrator reviews its history. Describe the problem clearly.",
    confirm: "Raise dispute",
    danger: true,
    reason: true,
  },
  archive: {
    title: "Archive this agreement?",
    text: "The record is kept in full and marked as archived.",
    confirm: "Archive",
    reason: true,
  },
};
const SERVICE_LABELS: Record<string, string> = {
  send: "Send for review",
  review: "Start review",
  accept: "Accept terms",
  decline: "Decline",
  request_changes: "Request changes",
  reject_changes: "Keep current terms",
  revise: "Revise terms",
  amend: "Propose amendment",
  sign: "Sign agreement",
  withdraw: "Withdraw",
  request_closure: "Confirm completion",
  confirm_closure: "Confirm completion",
  request_termination: "Request termination",
  confirm_termination: "Confirm termination",
  dispute: "Raise dispute",
  archive: "Archive",
};
const SERVICE_PRIMARY = ["send", "review", "accept", "sign", "confirm_closure"];
const NEGOTIABLE = ["SENT", "UNDER_REVIEW", "NEGOTIATING", "SIGNING_PENDING", "AMENDMENT_PENDING"];
const TERMINAL = ["COMPLETED", "CANCELLED", "TERMINATED", "EXPIRED", "WITHDRAWN", "DECLINED"];

function serviceActions(item: Agreement, userId: string | undefined) {
  const client = item.user_id === userId,
    wakeel = item.wakeel_id === userId,
    s = item.status;
  const recorded = (kind: string, version: number | null) =>
    item.acceptances?.some(
      (a) => a.kind === kind && a.version === version && a.user_id === userId,
    );
  const actions: string[] = [];
  if (wakeel && s === "DRAFT") actions.push("send");
  if (client && s === "SENT") actions.push("review");
  if (client && ["SENT", "UNDER_REVIEW", "NEGOTIATING", "AMENDMENT_PENDING"].includes(s))
    actions.push("accept");
  if (s === "SIGNING_PENDING" && !recorded("signature", item.current_version))
    actions.push("sign");
  if (client && NEGOTIABLE.includes(s)) actions.push("request_changes", "decline");
  if (wakeel && s === "REVISION_REQUESTED") actions.push("reject_changes");
  if (wakeel && ["DRAFT", "REVISION_REQUESTED", ...NEGOTIABLE].includes(s))
    actions.push("revise", "withdraw");
  if (wakeel && s === "ACTIVE") actions.push("amend");
  if (s === "ACTIVE") actions.push("request_closure", "request_termination");
  if (s === "CLOSURE_REQUESTED" && !recorded("completion", item.active_version))
    actions.push("confirm_closure");
  if (s === "TERMINATION_PENDING" && !recorded("termination", item.active_version))
    actions.push("confirm_termination");
  if (
    item.active_version &&
    ["ACTIVE", "CLOSURE_REQUESTED", "AMENDMENT_PENDING", "SIGNING_PENDING"].includes(s)
  )
    actions.push("dispute");
  if (TERMINAL.includes(s)) actions.push("archive");
  return actions;
}
function explainService(item: Agreement, client: boolean, actions: string[]) {
  switch (item.status) {
    case "DRAFT":
      return "This draft is private to you. Send it when it is ready for your client to review.";
    case "SENT":
    case "UNDER_REVIEW":
    case "NEGOTIATING":
      return client
        ? "Review the terms. You can accept them, request changes or decline."
        : "Waiting for your client to review these terms.";
    case "REVISION_REQUESTED":
      return client
        ? "You requested changes. Your Wakeel will revise the terms or respond."
        : "Your client requested changes. Revise the terms or explain why they stay as they are.";
    case "SIGNING_PENDING":
      return actions.includes("sign")
        ? "The terms are accepted. Your signature is needed on version " + item.current_version + "."
        : "You have signed. Waiting for the other party’s signature.";
    case "ACTIVE":
      return (
        "This agreement is in effect" +
        (item.expires_on ? " until " + day(item.expires_on) : "") +
        "."
      );
    case "AMENDMENT_PENDING":
      return (
        "An amendment is proposed. Version " +
        item.active_version +
        " stays in effect until both parties sign the new version."
      );
    case "CLOSURE_REQUESTED":
      return actions.includes("confirm_closure")
        ? "The other party confirmed completion. Confirm if the work is complete, or raise a dispute."
        : "You confirmed completion. Waiting for the other party.";
    case "TERMINATION_PENDING":
      return actions.includes("confirm_termination")
        ? "The other party asked to end this agreement. It ends only if you confirm."
        : "You asked to end this agreement. Waiting for the other party to confirm.";
    case "DISPUTED":
      return "A dispute was raised. An administrator is reviewing the agreement history.";
    case "COMPLETED":
      return "Both parties confirmed completion. The record is preserved.";
    case "EXPIRED":
      return "The signed term has ended. Related cases keep their own status.";
    case "TERMINATED":
      return "Both parties agreed to end this agreement. Related cases keep their own status.";
    case "DECLINED":
      return "The client declined this agreement.";
    case "WITHDRAWN":
      return "The Wakeel withdrew this proposal.";
    case "CANCELLED":
      return "This agreement was cancelled after an administrator’s review.";
    case "ARCHIVED":
      return "This agreement is archived. The full record is preserved.";
    default:
      return "";
  }
}
const SERVICE_TABS = ["document", "versions", "signatures", "history"];

function ServiceDetail({ item, reload }: { item: Agreement; reload: () => Promise<void> }) {
  const { user } = useSession();
  const toast = useToast();
  const { busy, run } = useAction();
  const [tab, setTab] = useTab(SERVICE_TABS);
  const [mode, setMode] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewed, setReviewed] = useState(false);
  const client = item.user_id === user?.id;
  const versions = (item.versions || []) as unknown as AnyVersion[];
  const acceptances = item.acceptances || [];
  const current = versions.find((v) => v.number === item.current_version);
  const actions = serviceActions(item, user?.id);
  const signedVersions = new Set(
    acceptances.filter((a) => a.kind === "signature").map((a) => a.version),
  );
  const roles = { [item.user_id]: "Client", [item.wakeel_id]: "Wakeel" };
  async function act(name: string, extra: Record<string, unknown> = {}) {
    try {
      await api("/agreements/" + item.id + "/actions", {
        action: name,
        revision: item.revision,
        ...extra,
      });
    } catch (error) {
      // The agreement changed elsewhere: show the latest state before a retry.
      if (error instanceof ApiError && error.status === 409) await reload();
      throw error;
    }
    await reload();
    toast.success(
      name === "sign" ? "Your signature was recorded." : "Your action was recorded.",
    );
  }
  const sheet = (version: AnyVersion) => (
    <DocumentSheet
      heading={String(version.terms.title || item.title)}
      kicker="Legal service agreement"
      reference={item.reference}
      version={version.number}
      digest={version.digest}
      created={version.created_at}
      clauses={SERVICE_CLAUSES}
      terms={version.terms}
      parties={[
        { label: "Client", name: item.people?.[item.user_id] || "Client" },
        { label: "Wakeel", name: item.people?.[item.wakeel_id] || "Wakeel" },
      ]}
      signatures={acceptances
        .filter((a) => a.kind === "signature" && a.version === version.number)
        .map((a) => ({ name: a.signed_name, role: roles[a.user_id], at: a.created_at }))}
    />
  );
  const confirm = SERVICE_MODES[mode];
  const editing = mode === "revise" || mode === "amend";
  return (
    <>
      <PageHeader
        title={item.title}
        badge={<StatusBadge status={item.status} />}
        subtitle={[
          "Service agreement",
          item.reference && "Reference " + item.reference,
          "Version " + item.current_version,
          item.active_version && item.active_version !== item.current_version
            ? "Version " + item.active_version + " in effect"
            : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        breadcrumbs={[{ label: "Agreements", href: "/agreements" }, { label: item.title }]}
        actions={actions
          .sort((a, b) => Number(SERVICE_PRIMARY.includes(b)) - Number(SERVICE_PRIMARY.includes(a)))
          .map((name) => (
            <Button
              key={name}
              variant={
                SERVICE_PRIMARY.includes(name)
                  ? "primary"
                  : SERVICE_MODES[name]?.danger
                    ? "danger"
                    : "secondary"
              }
              icon={
                name === "sign"
                  ? "signature"
                  : name === "revise" || name === "amend"
                    ? "pen"
                    : undefined
              }
              busy={busy === name}
              onClick={() =>
                name === "review" ? void run(name, () => act(name)) : setMode(name)
              }
            >
              {SERVICE_LABELS[name]}
            </Button>
          ))}
      />
      <div style={{ marginBottom: 18 }}>
        <Alert
          tone={
            ["DISPUTED", "DECLINED", "WITHDRAWN", "TERMINATED", "EXPIRED", "CANCELLED"].includes(
              item.status,
            )
              ? "warning"
              : ["ACTIVE", "COMPLETED"].includes(item.status)
                ? "success"
                : "info"
          }
          title={statusLabel(item.status)}
        >
          {explainService(item, client, actions)}
        </Alert>
      </div>
      <Tabs
        label="Agreement sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "document", label: "Document" },
          { id: "versions", label: "Versions", count: versions.length },
          { id: "signatures", label: "Signatures & approvals", count: acceptances.length },
          { id: "history", label: "History" },
        ]}
      />
      <div className="lm-tab-panel" key={tab} role="tabpanel">
        {tab === "document" &&
          (current ? (
            <div className="lm-split">
              {sheet(current)}
              <aside className="lm-stack">
                <Card title="Summary">
                  <KeyValue
                    items={[
                      ["Client", item.people?.[item.user_id]],
                      ["Wakeel", item.people?.[item.wakeel_id]],
                      ["Fees", termText("fees", current.terms)],
                      ["Start", termText("start_date", current.terms)],
                      ["Completion", termText("completion_date", current.terms)],
                      ["Signed term ends", item.expires_on ? day(item.expires_on) : ""],
                    ]}
                  />
                </Card>
                <Card title="Related" flush>
                  <div className="lm-list">
                    {item.conversation_id && (
                      <CardLink
                        href={"/messages/" + item.conversation_id}
                        title="Message the other party"
                      />
                    )}
                    {item.relationship_id && (
                      <CardLink href={"/workspaces/" + item.relationship_id} title="Open workspace" />
                    )}
                    {item.cases?.map((c) => (
                      <CardLink
                        key={c.id}
                        href={"/cases/" + c.id}
                        title={c.title}
                        description="Linked case"
                        status={c.status}
                      />
                    ))}
                    {item.relationship_id && item.status !== "DRAFT" && (
                      <CardLink
                        href={"/cases/new/" + item.relationship_id}
                        title="Open a new case"
                        description="Cases keep their own status and history."
                      />
                    )}
                  </div>
                </Card>
                {item.status === "COMPLETED" && (
                  <Card title="Review this engagement">
                    {reviewed ? (
                      <Alert tone="success">Your review was saved. Thank you.</Alert>
                    ) : (
                      <div className="lm-stack tight">
                        <p className="lm-small lm-muted">
                          Share how the engagement went. Reviews are published
                          without your name.
                        </p>
                        <Button variant="secondary" icon="star" onClick={() => setReviewing(true)}>
                          Write a review
                        </Button>
                      </div>
                    )}
                  </Card>
                )}
                <Button variant="secondary" icon="download" onClick={() => window.print()}>
                  Print or save as PDF
                </Button>
              </aside>
            </div>
          ) : (
            <EmptyState icon="scroll" title="This version could not be displayed." />
          ))}
        {tab === "versions" && (
          <VersionsPanel
            versions={versions}
            clauses={SERVICE_CLAUSES}
            meta={SERVICE_META}
            current={item.current_version}
            active={item.active_version}
            signed={signedVersions}
            people={item.people}
            renderSheet={sheet}
          />
        )}
        {tab === "signatures" && (
          <Card title="Signature and confirmation records" flush>
            <AcceptanceRecords acceptances={acceptances} roles={roles} />
          </Card>
        )}
        {tab === "history" && (
          <Card title="Negotiation and status history">
            <HistoryTimeline events={item.events || []} people={item.people} />
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setMode("")}
        title={confirm?.title || ""}
        confirmLabel={confirm?.confirm}
        danger={confirm?.danger}
        reason={confirm?.reason ? { label: "Reason", required: true } : undefined}
        onConfirm={(reason) => act(mode, { reason })}
      >
        {confirm?.text}
      </ConfirmDialog>
      <SignDialog
        open={mode === "sign"}
        onClose={() => setMode("")}
        version={current}
        accountName={user?.name || ""}
        onSign={(fields) => act("sign", fields)}
      />
      <Dialog
        open={editing}
        wide
        onClose={() => setMode("")}
        title={mode === "amend" ? "Propose an amendment" : "Revise the terms"}
        description={
          mode === "amend"
            ? "The version in effect stays in force until both parties sign the amended version."
            : "Saving creates a new version. Earlier versions stay in the history."
        }
      >
        {editing && (
          <Form
            key={mode}
            submit={mode === "amend" ? "Propose amendment" : "Publish new version"}
            onCancel={() => setMode("")}
            onSubmit={async (form) => {
              const terms = parseTerms(form);
              if (terms.completion_date < terms.start_date)
                throw new Error("Completion date must be on or after the start date.");
              await act(mode, { reason: text(form, "reason"), terms });
              setMode("");
            }}
          >
            <Field name="reason" label="What changed and why" rows={2} minLength={5} maxLength={2000} />
            <TermFields terms={current?.terms as unknown as Terms} />
          </Form>
        )}
      </Dialog>
      <Dialog
        open={reviewing}
        onClose={() => setReviewing(false)}
        title="Review this engagement"
        description="Your rating and review appear on the Wakeel’s public profile without your name."
      >
        {reviewing && (
          <Form
            submit="Submit review"
            onCancel={() => setReviewing(false)}
            onSubmit={async (form) => {
              if (!rating) throw new Error("Choose a rating from 1 to 5 stars.");
              await api("/reviews", {
                agreement_id: item.id,
                rating,
                body: text(form, "body"),
              });
              setReviewed(true);
              setReviewing(false);
              toast.success("Your review was saved.");
            }}
          >
            <div className="lm-row between nowrap">
              <span className="lm-strong">Overall rating</span>
              <Stars value={rating} onChange={setRating} size={22} />
            </div>
            <Field label="Your review" name="body" rows={4} minLength={5} maxLength={3000} />
          </Form>
        )}
      </Dialog>
    </>
  );
}

export function AgreementDetail({ id }: { id: string }) {
  const record = useData<Agreement>("/agreements/" + id);
  if (!record.data)
    return record.error ? (
      <>
        <PageHeader
          title="Agreement"
          breadcrumbs={[{ label: "Agreements", href: "/agreements" }, { label: "Agreement" }]}
        />
        <Card>
          <ErrorState message={record.error} onRetry={record.reload} />
        </Card>
      </>
    ) : (
      <PageSkeleton />
    );
  return record.data.kind === "multi_party" ? (
    <MultiPartyDetail agreement={record.data} reload={record.reload} />
  ) : (
    <ServiceDetail item={record.data} reload={record.reload} />
  );
}
// Re-exported for screens that only need a compact status chip list.
export { Badge };
