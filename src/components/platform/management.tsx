"use client";
/** Account screens (notifications, profile, settings) and platform administration. */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  api,
  date,
  day,
  relative,
  title as titleCase,
  type Admin,
  type Agreement,
  type Notification,
  type Report,
  type Review,
} from "@/lib/platform";
import { invalidate } from "@/lib/platform-cache";
import { useSession } from "./session";
import { setTheme, useTheme } from "./theme";
import { Icon, type IconName } from "./icons";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataState,
  Dialog,
  EmptyState,
  Field,
  Form,
  KeyValue,
  More,
  PageHeader,
  PasswordField,
  SearchInput,
  Skeleton,
  Stars,
  Stat,
  StatusBadge,
  Tabs,
  text,
  useAction,
  useData,
  useTab,
  useToast,
} from "./ui";

/* --------------------------------------------------------- notifications */
export function Notifications() {
  const result = useData<Notification[]>("/notifications");
  const { busy, run } = useAction();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unread = result.data?.filter((n) => !n.read_at).length || 0;
  const refresh = () => invalidate(["/notifications", "/dashboard"]);
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Updates about your requests, cases, agreements and messages."
        actions={
          <Button
            variant="secondary"
            icon="check"
            busy={busy === "all"}
            disabled={!unread}
            onClick={() =>
              void run(
                "all",
                async () => {
                  await api("/notifications/read-all", {});
                  refresh();
                },
                "All notifications marked as read.",
              )
            }
          >
            Mark all as read
          </Button>
        }
      />
      <div className="lm-toolbar">
        <div className="lm-segmented" role="group" aria-label="Filter notifications">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All
          </button>
          <button type="button" aria-pressed={filter === "unread"} onClick={() => setFilter("unread")}>
            Unread{unread ? ` (${unread})` : ""}
          </button>
        </div>
      </div>
      <Card flush>
        <DataState
          result={result}
          empty={
            <EmptyState icon="bell" title="You’re all caught up">
              New activity on your account will appear here.
            </EmptyState>
          }
        >
          {(rows) => {
            const shown = filter === "unread" ? rows.filter((n) => !n.read_at) : rows;
            if (!shown.length)
              return (
                <EmptyState icon="checkCircle" title="You’re all caught up">
                  There are no unread notifications.
                </EmptyState>
              );
            return (
              <div className="lm-list">
                {shown.map((n) => (
                  <Link
                    key={n.id}
                    href={n.href}
                    className="lm-list-item lm-notification"
                    data-unread={!n.read_at}
                    onClick={() => {
                      if (!n.read_at)
                        void api("/notifications/" + n.id + "/read", {})
                          .then(refresh)
                          .catch(() => {});
                    }}
                  >
                    <span className="lm-unread-dot" aria-hidden="true" />
                    <span className="lm-list-main">
                      <span className="lm-list-title">
                        {!n.read_at && <span className="sr-only">Unread: </span>}
                        {n.title}
                      </span>
                      <span className="lm-list-meta">{relative(n.created_at)}</span>
                    </span>
                    <Icon name="chevronRight" size={16} />
                  </Link>
                ))}
              </div>
            );
          }}
        </DataState>
        <More {...result} />
      </Card>
    </>
  );
}

/* ---------------------------------------------------------------- profile */
const REVIEW_KINDS: Record<string, string> = {
  agreement: "Agreement review",
  case: "Case rating",
  engagement: "Engagement rating",
};
function Reviews() {
  const reviews = useData<Review[]>("/reviews");
  return (
    <Card
      title="Client reviews"
      flush
      actions={
        reviews.data?.length ? (
          <span className="lm-row nowrap lm-small">
            <Stars value={reviews.data.reduce((sum, r) => sum + r.rating, 0) / reviews.data.length} />
            <span className="lm-strong lm-num">
              {(reviews.data.reduce((sum, r) => sum + r.rating, 0) / reviews.data.length).toFixed(1)}
            </span>
            <span className="lm-subtle">({reviews.data.length})</span>
          </span>
        ) : undefined
      }
    >
      <DataState
        result={reviews}
        empty={
          <EmptyState icon="star" title="No reviews yet">
            Ratings from completed cases and engagements appear here and on your public profile.
          </EmptyState>
        }
      >
        {(rows) => (
          <div className="lm-list">
            {rows.map((r) => (
              <div className="lm-list-item lm-review" key={r.id}>
                <div className="lm-list-main" style={{ gap: 6 }}>
                  <div className="lm-row" style={{ gap: 8 }}>
                    <Stars value={r.rating} />
                    <Badge plain>{REVIEW_KINDS[r.kind || "agreement"] || "Review"}</Badge>
                    <span className="lm-tiny lm-subtle">{day(r.created_at)}</span>
                  </div>
                  {r.body && <p className="lm-prose">{r.body}</p>}
                  {r.scores && Object.keys(r.scores).length > 0 && (
                    <p className="lm-tiny lm-subtle">
                      {Object.entries(r.scores)
                        .map(([key, value]) => `${titleCase(key)} ${value}/5`)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </DataState>
    </Card>
  );
}
export function Profile() {
  const { user, refresh } = useSession();
  const toast = useToast();
  if (!user) return null;
  const pro = user.professional;
  const wakeel = user.role === "wakeel";
  return (
    <>
      <PageHeader
        title="Profile"
        subtitle={
          wakeel
            ? "Your public professional details, as shown to clients in the directory."
            : "Your account details."
        }
        actions={
          <Button href="/settings" variant="secondary" icon="settings">
            Settings
          </Button>
        }
      />
      <div className="lm-split">
        <div className="lm-stack">
          <Card title="Details">
            <Form
              submit="Save changes"
              onSubmit={async (f) => {
                await api("/auth/profile", {
                  name: text(f, "name"),
                  city: text(f, "city"),
                  biography: text(f, "biography"),
                  specialization: text(f, "specialization"),
                  experience: Number(text(f, "experience") || 0),
                  qualifications: text(f, "qualifications"),
                  services: text(f, "services"),
                  fees: text(f, "fees"),
                });
                await refresh();
                toast.success("Profile updated.");
              }}
            >
              <div className="lm-form-grid">
                <Field label="Full name" name="name" value={user.name} minLength={2} maxLength={120} autoComplete="name" />
                <Field label="City" name="city" value={user.city} required={wakeel} maxLength={120} />
                {wakeel && (
                  <>
                    <Field label="Specialization" name="specialization" value={pro?.specialization} maxLength={160} />
                    <Field
                      label="Years of experience"
                      name="experience"
                      type="number"
                      value={pro?.experience}
                      min={0}
                      max={70}
                    />
                    <Field
                      full
                      label="Professional biography"
                      name="biography"
                      rows={5}
                      maxLength={4000}
                      value={pro?.biography}
                      required={false}
                      hint="Introduce your practice and the kind of matters you handle."
                    />
                    <Field
                      full
                      label="Qualifications"
                      name="qualifications"
                      rows={3}
                      maxLength={2000}
                      value={pro?.qualifications}
                      required={false}
                      hint="Degrees, enrolment and memberships, one per line."
                    />
                    <Field
                      full
                      label="Services"
                      name="services"
                      rows={3}
                      maxLength={2000}
                      value={pro?.services}
                      required={false}
                      hint="The services you offer, one per line."
                    />
                    <Field
                      full
                      label="Fees"
                      name="fees"
                      maxLength={200}
                      value={pro?.fees}
                      required={false}
                      hint="A short public line, such as “Consultation from PKR 3,000”."
                    />
                  </>
                )}
              </div>
            </Form>
          </Card>
          {wakeel && <Reviews />}
        </div>
        <Card>
          <div className="lm-stack">
            <div className="lm-row nowrap" style={{ gap: 14 }}>
              <Avatar name={user.name} size="large" />
              <div style={{ minWidth: 0 }}>
                <h2 style={{ overflowWrap: "anywhere" }}>{user.name}</h2>
                <p className="lm-small lm-muted" style={{ overflowWrap: "anywhere" }}>
                  {user.email}
                </p>
              </div>
            </div>
            <div className="lm-row">
              <Badge tone="primary" plain>
                {user.role === "user" ? "Client" : titleCase(user.role)}
              </Badge>
              {wakeel && <StatusBadge status={pro?.verification || "pending"} />}
            </div>
            {wakeel && pro?.verification === "pending" && (
              <Alert tone="info" title="Verification in progress">
                Your profile appears in the public directory once an administrator verifies your bar registration.
              </Alert>
            )}
            {wakeel && pro?.verification === "rejected" && (
              <Alert tone="danger" title="Verification was not approved">
                {pro.verification_reason || "Contact support for details."}
              </Alert>
            )}
            <hr className="lm-divider" />
            <KeyValue
              items={[
                ["Email", user.email],
                ["City", user.city],
                ["Bar registration", wakeel && pro?.bar_number],
              ]}
            />
            <p className="lm-tiny lm-subtle">
              Your email address{wakeel ? " and bar registration number" : ""} cannot be changed here.
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}

/* --------------------------------------------------------------- settings */
type Preferences = Record<"messages" | "agreements" | "cases" | "account", boolean>;
const PREFERENCES: [keyof Preferences, string, string][] = [
  ["messages", "Messages", "New messages from your Wakeel or client."],
  ["agreements", "Agreements", "Invitations, revisions, approvals and signatures."],
  ["cases", "Cases", "Proposals, fee changes, updates and completion."],
  ["account", "Account and hiring", "Hiring requests, engagements and profile updates."],
];
export function EmailPreferences() {
  const data = useData<Preferences>("/auth/email-preferences");
  const toast = useToast();
  return (
    <Card title="Email notifications">
      <DataState result={data} skeleton={<Skeleton rows={2} />}>
        {(preferences) => (
          <Form
            key={JSON.stringify(preferences)}
            submit="Save preferences"
            onSubmit={async (f) => {
              await api(
                "/auth/email-preferences",
                Object.fromEntries(PREFERENCES.map(([key]) => [key, f.get(key) === "on"])),
              );
              await data.reload();
              toast.success("Email preferences saved.");
            }}
          >
            <div className="lm-stack tight">
              {PREFERENCES.map(([key, label, hint]) => (
                <label key={key} className="lm-check lm-toggle-row">
                  <input type="checkbox" name={key} defaultChecked={preferences[key]} />
                  <span>
                    <span className="lm-strong">{label}</span>
                    <span className="lm-small lm-muted" style={{ display: "block" }}>
                      {hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <p className="lm-small lm-subtle">
              Security emails, such as verification codes and password changes, are always sent.
            </p>
          </Form>
        )}
      </DataState>
    </Card>
  );
}
const ACTIVITY: Record<string, string> = {
  login: "Signed in",
  password_changed: "Password changed",
  password_reset: "Password reset with a verification code",
  password_reset_requested: "Password reset requested",
  profile_updated: "Profile updated",
};
export function Settings() {
  const { user, logout } = useSession();
  const toast = useToast();
  const theme = useTheme();
  const { busy, run } = useAction();
  const activity = useData<{ id: string; action: string; created_at: string }[]>("/activity");
  const [formKey, setFormKey] = useState(0);
  return (
    <>
      <PageHeader title="Settings" subtitle="Password, notifications, appearance and account security." />
      <div className="lm-stack lm-settings">
        <Card title="Password">
          <Form
            key={formKey}
            submit="Update password"
            onSubmit={async (f) => {
              const password = String(f.get("password") || "");
              if (password !== String(f.get("confirm_password") || ""))
                throw new Error("The new passwords do not match.");
              await api("/auth/password", {
                current_password: String(f.get("current_password") || ""),
                password,
              });
              setFormKey((k) => k + 1);
              await activity.reload();
              toast.success("Password updated. Other devices were signed out.");
            }}
          >
            {/* Helps password managers attach the change to the right account. */}
            <input type="text" name="username" autoComplete="username" defaultValue={user?.email} hidden readOnly />
            <PasswordField label="Current password" name="current_password" autoComplete="current-password" />
            <div className="lm-form-grid">
              <PasswordField
                label="New password"
                name="password"
                autoComplete="new-password"
                minLength={6}
                strength
                hint="Use at least 6 characters. Longer passphrases are stronger."
              />
              <PasswordField label="Confirm new password" name="confirm_password" autoComplete="new-password" minLength={6} />
            </div>
          </Form>
        </Card>
        <EmailPreferences />
        <Card title="Appearance">
          <div className="lm-choice-grid" role="radiogroup" aria-label="Theme">
            {(["light", "dark"] as const).map((option) => (
              <label key={option} className="lm-choice">
                <input type="radio" name="theme" checked={theme === option} onChange={() => setTheme(option)} />
                <span className="lm-row nowrap" style={{ gap: 8 }}>
                  <Icon name={option === "light" ? "sun" : "moon"} size={16} />
                  {option === "light" ? "Light" : "Dark"}
                </span>
                <small>{option === "light" ? "Bright surfaces for daytime work." : "Dimmed surfaces for low light."}</small>
              </label>
            ))}
          </div>
        </Card>
        <Card title="Security activity" flush>
          <DataState
            result={activity}
            skeleton={
              <div style={{ padding: 18 }}>
                <Skeleton rows={3} />
              </div>
            }
            empty={<EmptyState icon="shield" title="No recent security activity" />}
          >
            {(rows) => (
              <div className="lm-list">
                {rows.slice(0, 8).map((row) => (
                  <div className="lm-list-item" key={row.id}>
                    <Icon name={row.action === "login" ? "user" : "lock"} className="lm-subtle" />
                    <span className="lm-list-main">
                      <span className="lm-list-title">{ACTIVITY[row.action] || titleCase(row.action)}</span>
                      <span className="lm-list-meta">{date(row.created_at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </DataState>
        </Card>
        <Card title="Session">
          <div className="lm-row between">
            <p className="lm-muted lm-small">
              Signed in as <span className="lm-strong">{user?.email}</span>.
            </p>
            <Button
              variant="danger"
              icon="logout"
              busy={busy === "logout"}
              onClick={() => void run("logout", logout)}
            >
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}

/* ---------------------------------------------------------- administration */
type Pending = {
  action: "verify" | "reject" | "suspend" | "restore" | "resolve_report" | "resolve_dispute";
  id: string;
  name: string;
  outcome?: "ACTIVE" | "CANCELLED";
};
const DECISIONS: Record<Pending["action"], { title: string; confirm: string; label: string; danger?: boolean }> = {
  verify: { title: "Verify this Wakeel?", confirm: "Verify Wakeel", label: "Verification evidence" },
  reject: { title: "Reject this application?", confirm: "Reject application", label: "Reason shown to the Wakeel", danger: true },
  suspend: { title: "Suspend this account?", confirm: "Suspend account", label: "Reason for suspension", danger: true },
  restore: { title: "Restore this account?", confirm: "Restore account", label: "Reason for restoring access" },
  resolve_report: { title: "Resolve this report?", confirm: "Resolve report", label: "Resolution (sent to the reporter)" },
  resolve_dispute: { title: "Resolve this dispute?", confirm: "Record resolution", label: "Resolution and evidence" },
};
const ADMIN_TABS = [
  ["overview", "Overview"],
  ["users", "Users"],
  ["verification", "Wakeel verification"],
  ["relationships", "Engagements"],
  ["cases", "Cases"],
  ["agreements", "Agreements"],
  ["hiring", "Hiring"],
  ["reports", "Reports"],
  ["disputes", "Disputes"],
  ["announcements", "Announcements"],
  ["audit", "Audit log"],
  ["settings", "Platform settings"],
] as const;
const COUNT_LABELS: [string, string, IconName][] = [
  ["platform_accounts", "Accounts", "users"],
  ["platform_relationships", "Engagements", "handshake"],
  ["platform_hiring_requests", "Hiring requests", "inbox"],
  ["platform_cases", "Cases", "briefcase"],
  ["platform_agreements", "Agreements", "scroll"],
  ["platform_conversations", "Conversations", "message"],
  ["platform_chats", "AI conversations", "sparkle"],
  ["platform_reports", "Reports", "flag"],
];

type RecordRows = { rows: Record<string, string | null>[]; people: Record<string, string>; has_more: boolean };
const RECORD_COLUMNS: Record<string, [string, string][]> = {
  relationships: [["user_id", "Client"], ["wakeel_id", "Wakeel"], ["status", "Status"], ["created_at", "Started"], ["ended_at", "Ended"]],
  cases: [["title", "Case"], ["category", "Category"], ["user_id", "Client"], ["wakeel_id", "Wakeel"], ["status", "Status"], ["payment_status", "Payment"], ["created_at", "Opened"]],
  agreements: [["title", "Agreement"], ["kind", "Type"], ["category", "Category"], ["creator_id", "Created by"], ["status", "Status"], ["updated_at", "Updated"]],
  hiring: [["category", "Category"], ["user_id", "Client"], ["wakeel_id", "Wakeel"], ["status", "Status"], ["created_at", "Requested"]],
};
function Records({ kind }: { kind: keyof typeof RECORD_COLUMNS }) {
  const [rows, setRows] = useState<RecordRows["rows"]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const { busy, run } = useAction();
  async function load(offset: number) {
    const result = await api<RecordRows>(`/admin/records?kind=${kind}&offset=${offset}`);
    setRows((current) => (offset ? [...current, ...result.rows] : result.rows));
    setPeople((current) => ({ ...current, ...result.people }));
    setMore(result.has_more);
  }
  useEffect(() => {
    let active = true;
    api<RecordRows>(`/admin/records?kind=${kind}&offset=0`)
      .then((result) => {
        if (!active) return;
        setRows(result.rows);
        setPeople(result.people);
        setMore(result.has_more);
        setError("");
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoaded(true));
    return () => {
      active = false;
    };
  }, [kind]);
  const columns = RECORD_COLUMNS[kind];
  const cell = (row: RecordRows["rows"][number], key: string): ReactNode => {
    const value = row[key];
    if (!value) return "—";
    if (key.endsWith("_id")) return people[value] || "—";
    if (key === "status" || key === "payment_status") return <StatusBadge status={value} />;
    if (key.endsWith("_at")) return day(value);
    if (key === "kind") return value === "multi_party" ? "Multi-party" : "Service";
    return value;
  };
  return (
    <div className="lm-stack">
      <Alert tone="info" title="Oversight view">
        Only record metadata is shown. Descriptions, messages, agreement terms and documents stay private to the
        participants. Viewing this list is recorded in the audit log.
      </Alert>
      <Card flush>
        {!loaded ? (
          <div style={{ padding: 18 }}>
            <Skeleton />
          </div>
        ) : error ? (
          <div style={{ padding: 18 }}>
            <Alert tone="danger">{error}</Alert>
          </div>
        ) : !rows.length ? (
          <EmptyState title="No records yet" />
        ) : (
          <div className="lm-table-wrap">
            <table className="lm-table responsive">
              <thead>
                <tr>
                  {columns.map(([, label]) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    {columns.map(([key, label]) => (
                      <td key={key} data-label={label} style={key.endsWith("_at") ? { whiteSpace: "nowrap" } : undefined}>
                        {cell(row, key)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {more && (
          <div className="lm-row" style={{ justifyContent: "center", padding: 14 }}>
            <Button variant="secondary" size="small" busy={busy === "more"} onClick={() => void run("more", () => load(rows.length))}>
              Load more
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function PlatformSettings() {
  const result = useData<Record<string, string | number | boolean>>("/admin/settings");
  const flag = (value: unknown, yes: string, no: string) =>
    value ? <Badge tone="success">{yes}</Badge> : <Badge tone="warning">{no}</Badge>;
  return (
    <Card title="Platform settings">
      <DataState result={result} skeleton={<Skeleton rows={3} />}>
        {(s) => (
          <div className="lm-stack">
            <KeyValue
              items={[
                ["Environment", titleCase(String(s.environment))],
                ["Email delivery (SMTP)", flag(s.email_delivery_configured, "Configured", "Not configured")],
                ["Password recovery by email", flag(s.password_recovery_available, "Available", "Unavailable")],
                ["Activity emails", flag(s.email_notifications_enabled, "Enabled", "Disabled")],
                ["Verification code validity", `${s.otp_expiry_minutes} minutes`],
                ["Verification attempts allowed", String(s.otp_max_attempts)],
                ["Minimum password length", `${s.password_min_length} characters`],
                ["Maximum document size", `${s.max_document_mb} MB`],
              ]}
            />
            <p className="lm-small lm-subtle">
              These values are read-only here. They are set through the API server’s environment variables and take
              effect after the server restarts. Secrets are never displayed.
            </p>
          </div>
        )}
      </DataState>
    </Card>
  );
}

function Announcements() {
  const toast = useToast();
  const [draft, setDraft] = useState<{ title: string; audience: string } | null>(null);
  const [formKey, setFormKey] = useState(0);
  const audiences: Record<string, string> = { all: "all clients and Wakeels", user: "all clients", wakeel: "all Wakeels" };
  return (
    <Card title="Send an announcement">
      <Form
        key={formKey}
        submit="Review and send"
        onSubmit={async (f) => setDraft({ title: text(f, "title"), audience: text(f, "audience") })}
      >
        <Field
          label="Announcement"
          name="title"
          minLength={5}
          maxLength={160}
          hint="Shown as an in-app notification. Keep it short and avoid personal or case details."
        />
        <Field
          label="Audience"
          name="audience"
          value="all"
          options={[["all", "Clients and Wakeels"], ["user", "Clients only"], ["wakeel", "Wakeels only"]]}
        />
      </Form>
      <ConfirmDialog
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title="Send this announcement?"
        confirmLabel="Send announcement"
        onConfirm={async () => {
          const result = await api<{ sent: number }>("/admin/announcements", draft);
          toast.success(`Announcement sent to ${result.sent} account${result.sent === 1 ? "" : "s"}.`);
          setFormKey((k) => k + 1);
        }}
      >
        <p>
          “{draft?.title}” will be delivered to {audiences[draft?.audience || "all"]}. This cannot be undone.
        </p>
      </ConfirmDialog>
    </Card>
  );
}

export function Administration() {
  const result = useData<Admin>("/admin");
  const toast = useToast();
  const [tab, setTab] = useTab(ADMIN_TABS.map(([id]) => id));
  const [pending, setPending] = useState<Pending | null>(null);
  const [view, setView] = useState<Report | Agreement | null>(null);
  const [messageOffset, setMessageOffset] = useState(0);
  const [search, setSearch] = useState("");
  const { busy, run } = useAction();
  const data = result.data;
  const names = Object.fromEntries((data?.users || []).map((u) => [u.id, u.name]));
  const waiting = data?.wakeels.filter((w) => w.verification === "pending").length || 0;
  const openReports = data?.reports.filter((r) => r.status === "OPEN").length || 0;
  const decision = pending && DECISIONS[pending.action];
  const openReport = (id: string, offset = 0) =>
    run("view" + id, async () => {
      setView(await api<Report>("/admin/reports/" + id + "?offset=" + offset));
      setMessageOffset(offset);
    });
  return (
    <>
      <PageHeader
        title="Administration"
        subtitle="Verify professionals, manage accounts and oversee platform activity."
        actions={
          <Button variant="secondary" icon="book" href="/admin/library">
            Legal library
          </Button>
        }
      />
      <Tabs
        label="Administration sections"
        value={tab}
        onChange={setTab}
        tabs={ADMIN_TABS.map(([id, label]) => ({
          id,
          label,
          count: id === "verification" ? waiting : id === "reports" ? openReports : id === "disputes" ? data?.disputes.length : undefined,
        }))}
      />
      <div className="lm-tab-panel" role="tabpanel" key={tab}>
        {["relationships", "cases", "agreements", "hiring"].includes(tab) ? (
          <Records kind={tab} key={tab} />
        ) : tab === "settings" ? (
          <PlatformSettings />
        ) : tab === "announcements" ? (
          <Announcements />
        ) : (
          <DataState result={result}>
            {(admin) =>
              tab === "overview" ? (
                <div className="lm-stack loose">
                  <div className="lm-stats lm-stagger">
                    <Stat
                      label="Awaiting verification"
                      value={waiting}
                      icon="shield"
                      attention={waiting > 0}
                      hint={waiting ? "Review Wakeel applications" : "Nothing waiting"}
                    />
                    {COUNT_LABELS.map(([key, label, icon]) => (
                      <Stat key={key} label={label} value={admin.counts[key] ?? 0} icon={icon} />
                    ))}
                  </div>
                  <div className="lm-cols-2">
                    <Card
                      title="Needs attention"
                      flush
                    >
                      <div className="lm-list">
                        {(
                          [
                            ["verification", "Wakeel applications to review", waiting],
                            ["reports", "Open content reports", openReports],
                            ["disputes", "Agreement disputes", admin.disputes.length],
                          ] as const
                        ).map(([id, label, count]) => (
                          <button key={id} className="lm-list-item" onClick={() => setTab(id)}>
                            <span className="lm-list-main">
                              <span className="lm-list-title">{label}</span>
                            </span>
                            <Badge tone={count ? "warning" : "neutral"} plain>
                              {count}
                            </Badge>
                            <Icon name="chevronRight" size={16} />
                          </button>
                        ))}
                      </div>
                    </Card>
                    <Card
                      title="Recent audit activity"
                      flush
                      actions={
                        <button className="lm-link lm-small" onClick={() => setTab("audit")}>
                          View all
                        </button>
                      }
                    >
                      <div className="lm-list">
                        {admin.audit.slice(0, 6).map((a) => (
                          <div className="lm-list-item" key={a.id}>
                            <span className="lm-list-main">
                              <span className="lm-list-title">{titleCase(a.action)}</span>
                              <span className="lm-list-meta">{relative(a.created_at)}</span>
                            </span>
                          </div>
                        ))}
                        {!admin.audit.length && <EmptyState title="No activity yet" />}
                      </div>
                    </Card>
                  </div>
                </div>
              ) : tab === "users" ? (
                <>
                  <div className="lm-toolbar">
                    <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" />
                    <span className="lm-small lm-subtle">Showing the {admin.users.length} newest accounts</span>
                  </div>
                  <Card flush>
                    {(() => {
                      const q = search.trim().toLowerCase();
                      const users = admin.users.filter(
                        (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
                      );
                      if (!users.length) return <EmptyState icon="users" title="No accounts match this search" />;
                      return (
                        <div className="lm-table-wrap">
                          <table className="lm-table responsive">
                            <thead>
                              <tr>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Role</th>
                                <th>City</th>
                                <th>Status</th>
                                <th>Joined</th>
                                <th>
                                  <span className="sr-only">Actions</span>
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {users.map((u) => (
                                <tr key={u.id}>
                                  <td data-label="Name">
                                    <span className="lm-row nowrap" style={{ gap: 10 }}>
                                      <Avatar name={u.name} size="small" />
                                      <span className="lm-strong" style={{ overflowWrap: "anywhere" }}>
                                        {u.name}
                                      </span>
                                    </span>
                                  </td>
                                  <td data-label="Email" style={{ overflowWrap: "anywhere" }}>
                                    {u.email}
                                  </td>
                                  <td data-label="Role">{u.role === "user" ? "Client" : titleCase(u.role)}</td>
                                  <td data-label="City">{u.city || "—"}</td>
                                  <td data-label="Status">
                                    <StatusBadge status={u.active ? "ACTIVE" : "SUSPENDED"} />
                                  </td>
                                  <td data-label="Joined">
                                    {day((u as unknown as { created_at?: string }).created_at)}
                                  </td>
                                  <td className="num">
                                    {u.role !== "admin" && (
                                      <Button
                                        size="small"
                                        variant={u.active ? "danger" : "secondary"}
                                        onClick={() =>
                                          setPending({ action: u.active ? "suspend" : "restore", id: u.id, name: u.name })
                                        }
                                      >
                                        {u.active ? "Suspend" : "Restore"}
                                      </Button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </Card>
                </>
              ) : tab === "verification" ? (
                admin.wakeels.length ? (
                  <div className="lm-grid">
                    {[...admin.wakeels]
                      .sort((a, b) => Number(b.verification === "pending") - Number(a.verification === "pending"))
                      .map((w) => (
                        <Card
                          key={w.user_id}
                          footer={
                            <>
                              {w.verification !== "rejected" && (
                                <Button
                                  size="small"
                                  variant="danger"
                                  onClick={() => setPending({ action: "reject", id: w.user_id, name: names[w.user_id] || "this Wakeel" })}
                                >
                                  Reject
                                </Button>
                              )}
                              {w.verification !== "verified" && (
                                <Button
                                  size="small"
                                  icon="check"
                                  onClick={() => setPending({ action: "verify", id: w.user_id, name: names[w.user_id] || "this Wakeel" })}
                                >
                                  Verify
                                </Button>
                              )}
                            </>
                          }
                        >
                          <div className="lm-stack">
                            <div className="lm-row between nowrap">
                              <span className="lm-row nowrap" style={{ gap: 10, minWidth: 0 }}>
                                <Avatar name={names[w.user_id] || "?"} />
                                <h3 className="lm-truncate">{names[w.user_id] || "Wakeel"}</h3>
                              </span>
                              <StatusBadge status={w.verification} />
                            </div>
                            <KeyValue
                              items={[
                                ["Bar number", w.bar_number],
                                ["Specialization", w.specialization],
                                ["Experience", `${w.experience} years`],
                                ["Decision note", w.verification_reason],
                              ]}
                            />
                          </div>
                        </Card>
                      ))}
                  </div>
                ) : (
                  <Card>
                    <EmptyState icon="shield" title="No Wakeel applications">
                      New professional registrations appear here for verification.
                    </EmptyState>
                  </Card>
                )
              ) : tab === "reports" ? (
                <Card flush>
                  {admin.reports.length ? (
                    <div className="lm-list">
                      {admin.reports.map((r) => (
                        <div className="lm-list-item lm-admin-row" key={r.id}>
                          <div className="lm-list-main" style={{ gap: 6 }}>
                            <div className="lm-row">
                              <span className="lm-strong">Conversation report</span>
                              <StatusBadge status={r.status} />
                            </div>
                            <p className="lm-prose lm-small">{r.reason}</p>
                            {r.resolution && (
                              <p className="lm-small lm-subtle">Resolution: {r.resolution}</p>
                            )}
                          </div>
                          <div className="lm-row">
                            <Button size="small" variant="secondary" icon="eye" busy={busy === "view" + r.id} onClick={() => void openReport(r.id)}>
                              Review messages
                            </Button>
                            {r.status === "OPEN" && (
                              <Button size="small" onClick={() => setPending({ action: "resolve_report", id: r.id, name: "report" })}>
                                Resolve
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon="flag" title="No reports">
                      Conversations reported by participants appear here.
                    </EmptyState>
                  )}
                </Card>
              ) : tab === "disputes" ? (
                <Card flush>
                  {admin.disputes.length ? (
                    <div className="lm-list">
                      {admin.disputes.map((a) => (
                        <div className="lm-list-item lm-admin-row" key={a.id}>
                          <div className="lm-list-main">
                            <span className="lm-list-title">{a.title}</span>
                            <span className="lm-list-meta">Signed agreement under dispute</span>
                          </div>
                          <div className="lm-row">
                            <Button
                              size="small"
                              variant="secondary"
                              icon="eye"
                              busy={busy === "view" + a.id}
                              onClick={() =>
                                void run("view" + a.id, async () => setView(await api<Agreement>("/admin/disputes/" + a.id)))
                              }
                            >
                              Review history
                            </Button>
                            <Button size="small" variant="secondary" onClick={() => setPending({ action: "resolve_dispute", id: a.id, name: a.title, outcome: "ACTIVE" })}>
                              Resume agreement
                            </Button>
                            <Button size="small" variant="danger" onClick={() => setPending({ action: "resolve_dispute", id: a.id, name: a.title, outcome: "CANCELLED" })}>
                              Cancel agreement
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon="scale" title="No open disputes">
                      Disputed service agreements appear here for a decision.
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <Card flush>
                  {admin.audit.length ? (
                    <div className="lm-table-wrap">
                      <table className="lm-table responsive">
                        <thead>
                          <tr>
                            <th>Action</th>
                            <th>Detail</th>
                            <th>When</th>
                          </tr>
                        </thead>
                        <tbody>
                          {admin.audit.map((a) => (
                            <tr key={a.id}>
                              <td data-label="Action">{titleCase(a.action)}</td>
                              <td data-label="Detail" style={{ overflowWrap: "anywhere" }}>
                                {a.action === "workspace" ? a.detail.split("|")[0] : a.detail || "—"}
                              </td>
                              <td data-label="When" style={{ whiteSpace: "nowrap" }}>
                                {date(a.created_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState icon="activity" title="No audit records yet" />
                  )}
                </Card>
              )
            }
          </DataState>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        title={decision?.title || ""}
        confirmLabel={
          pending?.action === "resolve_dispute"
            ? pending.outcome === "CANCELLED"
              ? "Cancel agreement"
              : "Resume agreement"
            : decision?.confirm
        }
        danger={decision?.danger || pending?.outcome === "CANCELLED"}
        reason={{ label: decision?.label || "Reason", required: true, minLength: 5 }}
        onConfirm={async (reason) => {
          await api("/admin/actions", {
            action: pending!.action,
            resource_id: pending!.id,
            reason,
            outcome: pending!.outcome || null,
          });
          await result.reload();
          setView(null);
          toast.success("Decision recorded.");
        }}
      >
        {pending?.action === "resolve_dispute" ? (
          <p>
            “{pending.name}” will be {pending.outcome === "CANCELLED" ? "cancelled" : "returned to its signed, active version"}.
            Both parties are notified and the decision is recorded in the audit log.
          </p>
        ) : pending?.action === "resolve_report" ? (
          <p>The reporter is notified with your resolution.</p>
        ) : (
          <p>
            This applies to <span className="lm-strong">{pending?.name}</span> and is recorded in the audit log.
            {pending?.action === "suspend" && " The account is signed out everywhere immediately."}
          </p>
        )}
      </ConfirmDialog>

      <Dialog
        wide
        open={Boolean(view)}
        onClose={() => setView(null)}
        title={view && "messages" in view ? "Reported conversation" : "Disputed agreement history"}
        description="This review is recorded in the audit log."
        footer={
          view && "messages" in view ? (
            <>
              <Button variant="secondary" size="small" disabled={messageOffset === 0} onClick={() => void openReport(view.id, Math.max(0, messageOffset - 200))}>
                Earlier messages
              </Button>
              <Button variant="secondary" size="small" disabled={(view.messages?.length || 0) < 200} onClick={() => void openReport(view.id, messageOffset + 200)}>
                Later messages
              </Button>
            </>
          ) : undefined
        }
      >
        {view && "messages" in view && (
          <>
            <Alert tone="neutral" title="Reason for the report">
              {view.reason}
            </Alert>
            {view.messages?.length ? (
              <div className="lm-stack tight">
                {view.messages.map((m) => (
                  <div key={m.id} className="lm-admin-message">
                    <small>
                      {names[m.sender_id] || "Participant"} · {date(m.created_at)}
                    </small>
                    <p className="lm-prose" dir="auto">
                      {m.body}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon="message" title="No messages on this page" />
            )}
          </>
        )}
        {view && "versions" in view && (
          <>
            {view.versions?.map((v) => (
              <details className="lm-accordion" key={v.id}>
                <summary>
                  Version {v.number} · {day(v.created_at)}
                </summary>
                <div className="lm-accordion-body">
                  <KeyValue items={Object.entries(v.terms).map(([key, value]) => [titleCase(key), String(value ?? "")])} />
                </div>
              </details>
            ))}
            <h3>Events</h3>
            <div className="lm-stack tight">
              {view.events?.map((e) => (
                <p key={e.id} className="lm-small">
                  <span className="lm-strong">{titleCase(e.action)}</span>
                  {e.reason ? " · " + e.reason : ""} <span className="lm-subtle">· {date(e.created_at)}</span>
                </p>
              ))}
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
