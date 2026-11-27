"use client";
/** General messages: conversation list and one thread. Case discussions live inside each case. */
import Link from "next/link";
import { useState } from "react";
import { api, relative, type Conversation } from "@/lib/platform";
import { Icon } from "./icons";
import { Thread } from "./thread";
import {
  Alert,
  Avatar,
  Button,
  DataState,
  Dialog,
  EmptyState,
  Field,
  Form,
  Menu,
  More,
  PageHeader,
  Skeleton,
  text,
  useData,
  useToast,
} from "./ui";
import { useSession } from "./session";

export function Messages({ id }: { id?: string }) {
  const { user } = useSession();
  const toast = useToast();
  const list = useData<Conversation[]>("/conversations");
  const thread = useData<Conversation>(id ? "/conversations/" + id : null);
  const [reporting, setReporting] = useState(false);
  const current = thread.data || list.data?.find((c) => c.id === id);
  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="General conversations with your Wakeels and clients."
        actions={user?.role === "user" && <Button variant="secondary" href="/wakeels" icon="search">Find a Wakeel</Button>}
      />
      <div className="lm-card lm-inbox" data-open={Boolean(id)}>
        <aside className="lm-inbox-list" aria-label="Conversations">
          <DataState
            result={list}
            skeleton={<div style={{ padding: 14 }}><Skeleton rows={5} /></div>}
            empty={
              <EmptyState icon="message" title="No conversations yet">
                {user?.role === "wakeel"
                  ? "Conversations start when a client messages you or sends a hiring request."
                  : "Message a Wakeel from their profile, or send a hiring request, to start a conversation."}
              </EmptyState>
            }
          >
            {(rows) => (
              <div className="lm-list">
                {rows.map((c) => (
                  <Link key={c.id} href={"/messages/" + c.id} className="lm-list-item" aria-current={c.id === id ? "true" : undefined}>
                    <Avatar name={c.peer_name} />
                    <span className="lm-list-main">
                      <span className="lm-list-title" style={{ fontWeight: c.unread ? 600 : 500 }}>{c.peer_name}</span>
                      <span className="lm-list-meta">{c.preview || "No messages yet"}</span>
                    </span>
                    <span className="lm-stack tight" style={{ alignItems: "flex-end", gap: 4, flex: "none" }}>
                      {c.updated_at && <span className="lm-tiny lm-subtle">{relative(c.updated_at)}</span>}
                      {c.unread > 0 && (
                        <span className="lm-count" aria-label={c.unread + " unread"}>{c.unread > 99 ? "99+" : c.unread}</span>
                      )}
                    </span>
                  </Link>
                ))}
                <More {...list} />
              </div>
            )}
          </DataState>
        </aside>
        <section className="lm-inbox-pane" aria-label="Conversation">
          {!id ? (
            <div className="lm-inbox-body">
              <EmptyState icon="message" title="Select a conversation">
                Choose a conversation from the list to read and reply.
              </EmptyState>
            </div>
          ) : (
            <>
              <div className="lm-inbox-head">
                <Link className="lm-icon-button lm-inbox-back" href="/messages" aria-label="Back to conversations">
                  <Icon name="arrowLeft" />
                </Link>
                {current ? (
                  <>
                    <Avatar name={current.peer_name} />
                    <h2 className="lm-grow lm-truncate">{current.peer_name}</h2>
                    {current.relationship_id && (
                      <Button variant="secondary" size="small" href={"/workspaces/" + current.relationship_id}>
                        Open workspace
                      </Button>
                    )}
                    <Menu label="Conversation options" trigger={<span className="lm-icon-button"><Icon name="more" /></span>}>
                      <button className="lm-menu-item danger" role="menuitem" onClick={() => setReporting(true)}>
                        <Icon name="flag" size={16} /> Report conversation
                      </button>
                    </Menu>
                  </>
                ) : (
                  <span className="lm-skeleton short" style={{ flex: 1, maxWidth: 180 }} />
                )}
              </div>
              <Thread source={"/conversations/" + id} />
            </>
          )}
        </section>
      </div>
      <Dialog
        open={reporting}
        onClose={() => setReporting(false)}
        title="Report this conversation"
        description="An administrator will review the conversation. The other person is not told who reported it."
      >
        {id && (
          <Form
            submit="Submit report"
            onCancel={() => setReporting(false)}
            onSubmit={async (form) => {
              await api("/reports", { conversation_id: id, reason: text(form, "reason") });
              toast.success("Your report was sent for review.");
              setReporting(false);
            }}
          >
            <Alert tone="warning">Administrators can read the reported messages while reviewing.</Alert>
            <Field label="What happened?" name="reason" rows={4} minLength={10} maxLength={8000} hint="At least 10 characters." />
          </Form>
        )}
      </Dialog>
    </>
  );
}
