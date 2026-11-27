"use client";
/** Role-aware dashboard. Everything on screen comes from one /dashboard request. */
import Link from "next/link";
import { relative, type Admin, type DashboardData } from "@/lib/platform";
import { useSession } from "./session";
import { Icon } from "./icons";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  DataState,
  EmptyState,
  PageHeader,
  PageSkeleton,
  Stat,
  StatusBadge,
  useData,
} from "./ui";

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}
function DateChip({ value }: { value: string }) {
  const date = new Date(value + "T00:00:00");
  return (
    <span className="lm-date-chip" aria-hidden="true">
      <strong>{date.getDate()}</strong>
      <span>{date.toLocaleDateString(undefined, { month: "short" })}</span>
    </span>
  );
}

function AdminOverview() {
  const admin = useData<Admin>("/admin");
  return (
    <DataState result={admin} skeleton={<PageSkeleton />}>
      {(data) => {
        const c = data.counts;
        const pending = data.wakeels.filter((w) => w.verification === "pending").length;
        const reports = data.reports.filter((r) => r.status === "OPEN").length;
        return (
          <div className="lm-stack loose">
            {(pending > 0 || reports > 0 || data.disputes.length > 0) && (
              <Alert tone="warning" title="Items need review" action={<Button href="/admin" size="small" variant="secondary">Review</Button>}>
                {pending} Wakeel verification{pending === 1 ? "" : "s"}, {reports} open report{reports === 1 ? "" : "s"} and{" "}
                {data.disputes.length} dispute{data.disputes.length === 1 ? "" : "s"} are waiting.
              </Alert>
            )}
            <div className="lm-stats six lm-stagger">
              <Stat label="Accounts" icon="users" value={c.platform_accounts ?? 0} href="/admin" />
              <Stat label="Pending verifications" icon="shield" value={pending} href="/admin" attention={pending > 0} />
              <Stat label="Engagements" icon="handshake" value={c.platform_relationships ?? 0} href="/admin" />
              <Stat label="Cases" icon="briefcase" value={c.platform_cases ?? 0} href="/admin" />
              <Stat label="Agreements" icon="scroll" value={c.platform_agreements ?? 0} href="/admin" />
              <Stat label="Open reports" icon="flag" value={reports} href="/admin" attention={reports > 0} />
            </div>
            <Card title="Recent audit activity" flush actions={<Link href="/admin#audit">Open administration</Link>}>
              {data.audit.length ? (
                <div className="lm-list">
                  {data.audit.slice(0, 8).map((entry) => (
                    <div className="lm-list-item" key={entry.id}>
                      <span className="lm-list-main">
                        <span className="lm-list-title">{entry.action.replaceAll("_", " ")}</span>
                        {entry.detail && <span className="lm-list-meta">{entry.detail}</span>}
                      </span>
                      <span className="lm-tiny lm-subtle">{relative(entry.created_at)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon="activity" title="No audited activity yet" />
              )}
            </Card>
          </div>
        );
      }}
    </DataState>
  );
}

export function Dashboard() {
  const { user } = useSession();
  const admin = user?.role === "admin";
  const wakeel = user?.role === "wakeel";
  const result = useData<DashboardData>(user && !admin ? "/dashboard" : null);
  const first = user?.name.split(" ")[0] || "";
  return (
    <>
      <PageHeader
        title={`${greeting()}, ${first}`}
        subtitle={
          admin
            ? "Platform activity and items that need administrative review."
            : wakeel
              ? "Your clients, cases and agreements at a glance."
              : "Your legal work, conversations and next steps in one place."
        }
        actions={
          admin ? (
            <Button href="/admin" icon="shield">Administration</Button>
          ) : wakeel ? (
            <Button href="/hiring" icon="handshake">Hiring requests</Button>
          ) : (
            <Button href="/wakeels" icon="search">Find a Wakeel</Button>
          )
        }
      />
      {admin ? (
        <AdminOverview />
      ) : (
        <DataState result={result} skeleton={<PageSkeleton />}>
          {(data) => {
            const c = data.counts;
            return (
              <div className="lm-stack loose">
                {wakeel && user?.professional?.verification !== "verified" && (
                  <Alert
                    tone={user?.professional?.verification === "rejected" ? "danger" : "warning"}
                    title={
                      user?.professional?.verification === "rejected"
                        ? "Your professional verification was not approved"
                        : "Your professional profile is awaiting verification"
                    }
                    action={<Button href="/profile" size="small" variant="secondary">View profile</Button>}
                  >
                    {user?.professional?.verification_reason ||
                      "Clients can find and hire you once an administrator verifies your bar registration."}
                  </Alert>
                )}
                {c.invitations > 0 && (
                  <Alert
                    tone="info"
                    title={`You have ${c.invitations} agreement invitation${c.invitations === 1 ? "" : "s"}`}
                    action={<Button href="/agreements/invitations" size="small" variant="secondary">Review</Button>}
                  >
                    Accept an invitation to read the agreement and take part.
                  </Alert>
                )}
                <div className="lm-stats six lm-stagger">
                  {wakeel ? (
                    <>
                      <Stat label="Active clients" icon="users" value={c.relationships} href="/workspaces" />
                      <Stat label="Hiring requests" icon="handshake" value={c.hiring_requests} href="/hiring" attention={c.hiring_requests > 0} />
                      <Stat label="Active cases" icon="briefcase" value={c.active_cases} href="/cases" />
                      <Stat label="Cases awaiting action" icon="clock" value={c.cases_awaiting_action + c.pending_approvals} href="/cases" attention={c.cases_awaiting_action + c.pending_approvals > 0} />
                      <Stat label="Pending agreements" icon="scroll" value={c.pending_agreements} href="/agreements" />
                      <Stat label="Pending signatures" icon="signature" value={c.signature_requests} href="/agreements" attention={c.signature_requests > 0} />
                    </>
                  ) : (
                    <>
                      <Stat label="Active Wakeels" icon="users" value={c.relationships} href="/workspaces" />
                      <Stat label="Active cases" icon="briefcase" value={c.active_cases} href="/cases" />
                      <Stat label="Pending approvals" icon="clock" value={c.pending_approvals} href="/cases" attention={c.pending_approvals > 0} hint={c.pending_approvals ? "Waiting for your decision" : undefined} />
                      <Stat label="Completed cases" icon="checkCircle" value={c.completed_cases} href="/cases" />
                      <Stat label="Pending agreements" icon="scroll" value={c.pending_agreements} href="/agreements" />
                      <Stat label="Signature requests" icon="signature" value={c.signature_requests} href="/agreements" attention={c.signature_requests > 0} />
                    </>
                  )}
                </div>
                <div className="lm-split">
                  <div className="lm-stack">
                    <Card title="Needs your attention" flush actions={<Link href="/cases">All cases</Link>}>
                      {data.attention.length ? (
                        <div className="lm-list">
                          {data.attention.map((item) => (
                            <Link className="lm-list-item" key={item.id} href={"/cases/" + item.id}>
                              <span className="lm-list-main">
                                <span className="lm-list-title">{item.title}</span>
                                <span className="lm-list-meta">Updated {relative(item.updated_at)}</span>
                              </span>
                              <StatusBadge status={item.status} />
                              <Icon name="chevronRight" size={16} />
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <EmptyState icon="checkCircle" title="Nothing is waiting on you">
                          Case proposals, fee decisions and requests for your input will appear here.
                        </EmptyState>
                      )}
                    </Card>
                    <Card title="Recent activity" flush actions={<Link href="/notifications">View all</Link>}>
                      {data.activity.length ? (
                        <div className="lm-list">
                          {data.activity.map((item) => (
                            <Link className="lm-list-item" key={item.id} href={item.href}>
                              <span className="lm-dot" data-off={Boolean(item.read_at)} aria-label={item.read_at ? undefined : "Unread"} />
                              <span className="lm-list-main">
                                <span className="lm-list-title" style={{ fontWeight: item.read_at ? 400 : 500 }}>{item.title}</span>
                                <span className="lm-list-meta">{relative(item.created_at)}</span>
                              </span>
                              <Icon name="chevronRight" size={16} />
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <EmptyState icon="activity" title="No activity yet">
                          Updates about your requests, cases and agreements will be listed here.
                        </EmptyState>
                      )}
                    </Card>
                  </div>
                  <div className="lm-stack">
                    <Card title="Upcoming deadlines" flush actions={<Link href="/calendar">Calendar</Link>}>
                      {data.deadlines.length ? (
                        <div className="lm-list">
                          {data.deadlines.map((item) => (
                            <Link className="lm-list-item" key={item.id} href={"/cases/" + item.case_id}>
                              <DateChip value={item.due_on} />
                              <span className="lm-list-main">
                                <span className="lm-list-title">{item.title}</span>
                                <span className="lm-list-meta">{item.case_title}</span>
                              </span>
                              <Badge plain>{item.kind}</Badge>
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <EmptyState icon="calendar" title="No upcoming dates">
                          Hearings, meetings and deadlines added to your cases appear here.
                        </EmptyState>
                      )}
                    </Card>
                    <Card title="Recent messages" flush actions={<Link href="/messages">Inbox</Link>}>
                      {data.messages.length ? (
                        <div className="lm-list">
                          {data.messages.map((item) => (
                            <Link className="lm-list-item" key={item.conversation_id} href={"/messages/" + item.conversation_id}>
                              <Avatar name={item.peer_name} />
                              <span className="lm-list-main">
                                <span className="lm-list-title">{item.peer_name}</span>
                                <span className="lm-list-meta">{item.preview}</span>
                              </span>
                              {item.unread ? <Badge tone="primary">New</Badge> : <span className="lm-tiny lm-subtle">{relative(item.updated_at)}</span>}
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <EmptyState icon="message" title="No messages yet" />
                      )}
                    </Card>
                    <Card title="Quick actions">
                      <div className="lm-quick">
                        {wakeel ? (
                          <>
                            <Button variant="secondary" href="/workspaces" icon="users">My clients</Button>
                            <Button variant="secondary" href="/cases/new" icon="briefcase">New case</Button>
                            <Button variant="secondary" href="/agreements/create" icon="scroll">New agreement</Button>
                            <Button variant="secondary" href="/ask" icon="sparkle">Ask the AI assistant</Button>
                          </>
                        ) : (
                          <>
                            <Button variant="secondary" href="/wakeels" icon="search">Find a Wakeel</Button>
                            <Button variant="secondary" href="/ask" icon="sparkle">Ask the AI assistant</Button>
                            <Button variant="secondary" href="/cases/new" icon="briefcase">New case</Button>
                            <Button variant="secondary" href="/agreements/create" icon="scroll">New agreement</Button>
                          </>
                        )}
                      </div>
                    </Card>
                  </div>
                </div>
              </div>
            );
          }}
        </DataState>
      )}
    </>
  );
}
