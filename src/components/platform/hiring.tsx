"use client";
/** Hiring requests: list for both roles and the request detail with its actions. */
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, date, day, money, relative, title as titleCase, type HiringRequest } from "@/lib/platform";
import { useSession } from "./session";
import { DocumentList, UploadDialog } from "./documents-ui";
import {
  Alert,
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  DataState,
  EmptyState,
  KeyValue,
  More,
  PageHeader,
  Skeleton,
  StatusBadge,
  Timeline,
  useAction,
  useData,
  useToast,
  type TimelineEntry,
} from "./ui";

const COMMUNICATION: Record<string, string> = {
  chat: "LegalMind chat",
  phone: "Phone call",
  video: "Video call",
  in_person: "In person",
  email: "Email",
};

export function HiringRequests() {
  const { user } = useSession();
  const wakeel = user?.role === "wakeel";
  const [filter, setFilter] = useState<"open" | "all">("open");
  const list = useData<HiringRequest[]>("/hiring-requests" + (filter === "open" ? "?status=open" : ""));
  return (
    <>
      <PageHeader
        title={wakeel ? "Hiring requests" : "Your hiring requests"}
        subtitle={
          wakeel
            ? "Requests from clients who want to engage you. Accepting one opens a shared workspace."
            : "Requests you have sent to Wakeels. An accepted request opens a shared workspace."
        }
        actions={!wakeel && <Button href="/wakeels" icon="search">Find a Wakeel</Button>}
      />
      <div className="lm-toolbar">
        <div className="lm-segmented" role="group" aria-label="Filter requests">
          <button type="button" aria-pressed={filter === "open"} onClick={() => setFilter("open")}>
            Open
          </button>
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All
          </button>
        </div>
      </div>
      <div className="lm-card">
        <DataState
          result={list}
          skeleton={<div style={{ padding: 18 }}><Skeleton /></div>}
          empty={
            <EmptyState
              icon="handshake"
              title={filter === "open" ? "No open hiring requests" : "No hiring requests yet"}
              action={
                filter === "open" ? (
                  <Button variant="secondary" onClick={() => setFilter("all")}>Show all requests</Button>
                ) : !wakeel ? (
                  <Button href="/wakeels" icon="search">Find a Wakeel</Button>
                ) : undefined
              }
            >
              {wakeel
                ? "When a client asks to hire you, the request appears here for your response."
                : "Browse verified Wakeels and send a request describing the help you need."}
            </EmptyState>
          }
        >
          {(rows) => (
            <>
              <div className="lm-table-wrap">
                <table className="lm-table responsive">
                  <thead>
                    <tr>
                      <th>{wakeel ? "Client" : "Wakeel"}</th>
                      <th>Category</th>
                      <th className="num">Budget</th>
                      <th>Status</th>
                      <th>Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <td data-label={wakeel ? "Client" : "Wakeel"}>
                          <Link className="lm-row-link lm-row nowrap" href={"/hiring/" + row.id}>
                            <Avatar name={row.peer_name || "?"} size="small" />
                            {row.peer_name}
                          </Link>
                        </td>
                        <td data-label="Category">{row.category}</td>
                        <td data-label="Budget" className="num">{money(row.budget)}</td>
                        <td data-label="Status"><StatusBadge status={row.status} /></td>
                        <td data-label="Updated"><span className="lm-subtle">{relative(row.updated_at)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <More {...list} />
            </>
          )}
        </DataState>
      </div>
    </>
  );
}

function progress(row: HiringRequest): TimelineEntry[] {
  const items: TimelineEntry[] = [
    { id: "pending", title: "Request sent", meta: date(row.created_at), tone: "success" },
    {
      id: "discussion",
      title: "Under discussion",
      meta: row.status === "UNDER_DISCUSSION" ? "The Wakeel wants to discuss the request first" : "Optional step",
      tone: row.status === "UNDER_DISCUSSION" ? "primary" : undefined,
      icon: row.status === "UNDER_DISCUSSION" ? "message" : "clock",
    },
  ];
  if (row.status === "ACCEPTED")
    items.push({ id: "end", title: "Accepted — engagement started", meta: date(row.updated_at), tone: "success" });
  else if (row.status === "REJECTED")
    items.push({ id: "end", title: "Declined by the Wakeel", meta: date(row.updated_at), tone: "danger", icon: "x" });
  else if (row.status === "CANCELLED")
    items.push({ id: "end", title: "Cancelled by the client", meta: date(row.updated_at), tone: "danger", icon: "x" });
  else items.push({ id: "end", title: "Decision", meta: "Accepted or declined by the Wakeel", icon: "clock" });
  return items;
}

export function HiringDetail({ id }: { id: string }) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const result = useData<HiringRequest>("/hiring-requests/" + id);
  const { busy, run } = useAction();
  const [dialog, setDialog] = useState<"reject" | "cancel" | "accept" | null>(null);
  const [uploading, setUploading] = useState(false);
  const act = (action: string, reason = "") =>
    api<HiringRequest>("/hiring-requests/" + id + "/actions", { action, reason });
  return (
    <DataState result={result} skeleton={<div className="lm-stack loose"><span className="lm-skeleton title" /><Skeleton rows={5} /></div>}>
      {(row) => {
        const wakeel = user?.id === row.wakeel_id;
        const peer = row.people?.[wakeel ? row.user_id : row.wakeel_id] || "";
        const can = (name: string) => row.actions?.includes(name);
        const open = row.status === "PENDING" || row.status === "UNDER_DISCUSSION";
        return (
          <>
            <PageHeader
              title={row.category}
              breadcrumbs={[{ label: "Hiring requests", href: "/hiring" }, { label: row.category }]}
              badge={<StatusBadge status={row.status} />}
              subtitle={
                wakeel
                  ? `Request from ${peer} · sent ${day(row.created_at)}`
                  : `Request to ${peer} · sent ${day(row.created_at)}`
              }
              actions={
                <>
                  <Button variant="secondary" icon="message" href={"/messages/" + row.conversation_id}>
                    Open conversation
                  </Button>
                  {can("discuss") && (
                    <Button
                      variant="secondary"
                      busy={busy === "discuss"}
                      onClick={() =>
                        void run("discuss", async () => {
                          await act("discuss");
                          await result.reload();
                        }, "The client was told you want to discuss the request.")
                      }
                    >
                      Start discussion
                    </Button>
                  )}
                  {can("reject") && (
                    <Button variant="danger" onClick={() => setDialog("reject")}>Decline</Button>
                  )}
                  {can("accept") && (
                    <Button icon="check" onClick={() => setDialog("accept")}>Accept</Button>
                  )}
                  {can("cancel") && (
                    <Button variant="danger" onClick={() => setDialog("cancel")}>Cancel request</Button>
                  )}
                </>
              }
            />
            <div className="lm-stack">
              {row.status === "ACCEPTED" && row.relationship_id && (
                <Alert
                  tone="success"
                  title="This request was accepted"
                  action={<Button size="small" href={"/workspaces/" + row.relationship_id} iconRight="arrowRight">Open workspace</Button>}
                >
                  Your shared workspace is ready for messages, cases, agreements and documents.
                </Alert>
              )}
              {row.status === "UNDER_DISCUSSION" && (
                <Alert tone="info" title="Under discussion">
                  {wakeel
                    ? "Discuss the request with the client in your conversation, then accept or decline."
                    : `${peer} would like to discuss your request before deciding. Continue in your conversation.`}
                </Alert>
              )}
              {(row.status === "REJECTED" || row.status === "CANCELLED") && (
                <Alert tone="danger" title={row.status === "REJECTED" ? "This request was declined" : "This request was cancelled"}>
                  {row.response_reason || "No reason was given."}
                </Alert>
              )}
              <div className="lm-split">
                <div className="lm-stack">
                  <Card title="Request details">
                    <div className="lm-stack">
                      <div>
                        <h3>Legal assistance required</h3>
                        <p className="lm-prose" style={{ marginTop: 4 }}>{row.requirements}</p>
                      </div>
                      <div>
                        <h3>Problem description</h3>
                        <p className="lm-prose" style={{ marginTop: 4 }}>{row.description}</p>
                      </div>
                      {row.notes && (
                        <div>
                          <h3>Additional notes</h3>
                          <p className="lm-prose" style={{ marginTop: 4 }}>{row.notes}</p>
                        </div>
                      )}
                    </div>
                  </Card>
                  <Card
                    title="Supporting documents"
                    flush
                    actions={
                      !wakeel && open && (
                        <Button variant="secondary" size="small" icon="upload" onClick={() => setUploading(true)}>
                          Upload
                        </Button>
                      )
                    }
                  >
                    <DocumentList
                      documents={row.documents || []}
                      people={row.people}
                      emptyText="No supporting documents were added."
                    />
                  </Card>
                </div>
                <div className="lm-stack">
                  <Card title="Summary">
                    <KeyValue
                      items={[
                        ["Client", row.people?.[row.user_id]],
                        ["Wakeel", <Link key="w" href={"/wakeels/" + row.wakeel_id}>{row.people?.[row.wakeel_id]}</Link>],
                        ["Category", row.category],
                        ["Communication", COMMUNICATION[row.communication] || titleCase(row.communication)],
                        ["Proposed budget", money(row.budget)],
                        ["Sent", date(row.created_at)],
                        ["Last updated", date(row.updated_at)],
                        ["Wakeel's note", row.status === "ACCEPTED" ? row.response_reason : null],
                      ]}
                    />
                  </Card>
                  <Card title="Progress">
                    <Timeline items={progress(row)} />
                  </Card>
                </div>
              </div>
            </div>
            <ConfirmDialog
              open={dialog === "accept"}
              onClose={() => setDialog(null)}
              title="Accept this hiring request?"
              confirmLabel="Accept and open workspace"
              reason={{ label: "Note to the client", placeholder: "e.g. Happy to help. Let's start with a case proposal." }}
              onConfirm={async (reason) => {
                const updated = await act("accept", reason);
                toast.success("Request accepted. Your shared workspace is ready.");
                if (updated.relationship_id) router.push("/workspaces/" + updated.relationship_id);
                else await result.reload();
              }}
            >
              Accepting starts a professional engagement with {peer} and opens a shared workspace for messages, cases,
              agreements and documents.
            </ConfirmDialog>
            <ConfirmDialog
              open={dialog === "reject"}
              onClose={() => setDialog(null)}
              title="Decline this hiring request?"
              confirmLabel="Decline request"
              danger
              reason={{ label: "Reason for declining", required: true, minLength: 5, placeholder: "The client will see this reason." }}
              onConfirm={async (reason) => {
                await act("reject", reason);
                toast.success("Request declined.");
                await result.reload();
              }}
            >
              The client will be notified. This cannot be undone; they would need to send a new request.
            </ConfirmDialog>
            <ConfirmDialog
              open={dialog === "cancel"}
              onClose={() => setDialog(null)}
              title="Cancel this hiring request?"
              confirmLabel="Cancel request"
              danger
              reason={{ label: "Reason" }}
              onConfirm={async (reason) => {
                await act("cancel", reason);
                toast.success("Request cancelled.");
                await result.reload();
              }}
            >
              {peer} will be notified. You can send a new request later.
            </ConfirmDialog>
            <UploadDialog
              open={uploading}
              onClose={() => setUploading(false)}
              path={"/hiring-requests/" + id + "/documents"}
              onDone={() => void result.reload()}
            />
          </>
        );
      }}
    </DataState>
  );
}
