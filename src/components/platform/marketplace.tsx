"use client";
/** Public Wakeel directory, Wakeel profile and the hiring request form. */
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  CASE_CATEGORIES,
  day,
  type Conversation,
  type HiringRequest,
  type Wakeel,
} from "@/lib/platform";
import { useSession } from "./session";
import { UploadDialog } from "./documents-ui";
import { Icon } from "./icons";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  DataState,
  EmptyState,
  Field,
  Form,
  KeyValue,
  More,
  optional,
  PageHeader,
  SearchInput,
  Skeleton,
  Stars,
  text,
  useAction,
  useData,
  useDebounced,
  useToast,
} from "./ui";

const REVIEW_KIND: Record<string, string> = {
  agreement: "Agreement review",
  case: "Case rating",
  engagement: "Engagement rating",
};
const years = (n: number) => `${n} year${n === 1 ? "" : "s"} of experience`;

function Rating({ wakeel }: { wakeel: Wakeel }) {
  return wakeel.review_count && wakeel.rating ? (
    <span className="lm-row nowrap lm-small" style={{ gap: 6 }}>
      <Stars value={wakeel.rating} />
      <span className="lm-strong lm-num">{wakeel.rating.toFixed(1)}</span>
      <span className="lm-subtle">
        ({wakeel.review_count} review{wakeel.review_count === 1 ? "" : "s"})
      </span>
    </span>
  ) : (
    <span className="lm-small lm-subtle">No reviews yet</span>
  );
}

function WakeelProfile({ id }: { id: string }) {
  const profile = useData<Wakeel>("/wakeels/" + id);
  const { user } = useSession();
  const router = useRouter();
  const { busy, run } = useAction();
  const canHire = !user || user.role === "user";
  async function message() {
    if (!user) {
      router.push("/login?next=" + encodeURIComponent("/wakeels/" + id));
      return;
    }
    const thread = await run("message", () =>
      api<Conversation>("/conversations", { wakeel_id: id }),
    );
    if (thread) router.push("/messages/" + thread.id);
  }
  return (
    <DataState
      result={profile}
      skeleton={
        <div className="lm-stack loose">
          <span className="lm-skeleton title" />
          <span className="lm-skeleton block" style={{ height: 160 }} />
          <Skeleton rows={3} />
        </div>
      }
    >
      {(w) => (
        <>
          <PageHeader
            title={w.name}
            breadcrumbs={[{ label: "Find a Wakeel", href: "/wakeels" }, { label: w.name }]}
            badge={<Badge tone="success">Verified Wakeel</Badge>}
            subtitle={[w.specialization, w.city].filter(Boolean).join(" · ")}
            actions={
              canHire && (
                <>
                  <Button variant="secondary" icon="message" busy={busy === "message"} onClick={() => void message()}>
                    Send a message
                  </Button>
                  <Button
                    icon="handshake"
                    href={user ? "/hire/" + w.id : "/login?next=" + encodeURIComponent("/hire/" + w.id)}
                  >
                    Hire this Wakeel
                  </Button>
                </>
              )
            }
          />
          <div className="lm-split">
            <div className="lm-stack">
              {w.biography && (
                <Card title="About">
                  <p className="lm-prose">{w.biography}</p>
                </Card>
              )}
              {w.qualifications && (
                <Card title="Qualifications">
                  <p className="lm-prose">{w.qualifications}</p>
                </Card>
              )}
              {w.services && (
                <Card title="Services">
                  <p className="lm-prose">{w.services}</p>
                </Card>
              )}
              <Card
                title="Client reviews"
                flush
                actions={<Rating wakeel={w} />}
              >
                {w.reviews?.length ? (
                  w.reviews.map((review) => (
                    <article className="lm-review" key={review.id}>
                      <div className="lm-row between">
                        <span className="lm-row" style={{ gap: 8 }}>
                          <Stars value={review.rating} />
                          <Badge plain>{REVIEW_KIND[review.kind || "agreement"] || "Review"}</Badge>
                        </span>
                        <time className="lm-tiny lm-subtle">{day(review.created_at)}</time>
                      </div>
                      {review.body && (
                        <p className="lm-prose lm-small" style={{ marginTop: 8 }}>
                          {review.body}
                        </p>
                      )}
                    </article>
                  ))
                ) : (
                  <EmptyState icon="star" title="No reviews yet">
                    Reviews are published after a client completes a case or engagement with this Wakeel.
                  </EmptyState>
                )}
              </Card>
            </div>
            <Card title="Professional details">
              <div className="lm-stack">
                <div className="lm-profile-head">
                  <Avatar name={w.name} size="large" />
                  <div>
                    <p className="lm-strong">{w.name}</p>
                    <Rating wakeel={w} />
                  </div>
                </div>
                <KeyValue
                  items={[
                    ["Specialization", w.specialization],
                    ["Experience", years(w.experience)],
                    ["City", w.city],
                    ["Bar registration", w.bar_number],
                    ["Fees", w.fees],
                  ]}
                />
                {!w.fees && (
                  <p className="lm-tiny lm-subtle">
                    Fees are agreed per case after you discuss your matter.
                  </p>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </DataState>
  );
}

export function Wakeels({ id }: { id?: string }) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [specialization, setSpecialization] = useState("");
  const filters = useDebounced({ name, city, specialization }, 350);
  const query = new URLSearchParams(
    Object.entries({ q: filters.name.trim(), city: filters.city.trim(), specialization: filters.specialization.trim() }).filter(
      ([, value]) => value,
    ),
  ).toString();
  const list = useData<Wakeel[]>(id ? null : "/wakeels" + (query ? "?" + query : ""));
  if (id) return <WakeelProfile id={id} />;
  const filtered = Boolean(query);
  return (
    <>
      <PageHeader
        title="Find a Wakeel"
        subtitle="Every professional listed here has had their bar registration verified by LegalMind."
      />
      <div className="lm-directory-filters" role="search">
        <SearchInput value={name} onChange={setName} placeholder="Search by name" />
        <SearchInput value={city} onChange={setCity} placeholder="City" />
        <SearchInput value={specialization} onChange={setSpecialization} placeholder="Specialization" />
      </div>
      <DataState
        result={list}
        skeleton={
          <div className="lm-grid">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="lm-skeleton block" style={{ height: 190 }} />
            ))}
          </div>
        }
        empty={
          <div className="lm-card">
            <EmptyState
              icon="search"
              title={filtered ? "No Wakeels match your search" : "No verified Wakeels are listed yet"}
              action={
                filtered ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setName("");
                      setCity("");
                      setSpecialization("");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            >
              {filtered
                ? "Try a different name, city or area of practice."
                : "Verified professionals will appear here as they join."}
            </EmptyState>
          </div>
        }
      >
        {(rows) => (
          <>
            <p className="lm-small lm-subtle" style={{ marginBottom: 12 }} aria-live="polite">
              {rows.length} verified Wakeel{rows.length === 1 ? "" : "s"}
            </p>
            <div className="lm-grid lm-stagger">
              {rows.map((w) => (
                <Link className="lm-card" key={w.id} href={"/wakeels/" + w.id}>
                  <article className="lm-wakeel-card">
                    <div className="lm-wakeel-head">
                      <Avatar name={w.name} />
                      <div className="lm-grow">
                        <h2>{w.name}</h2>
                        <p className="lm-small lm-muted">{w.specialization}</p>
                      </div>
                      <Badge tone="success">Verified</Badge>
                    </div>
                    <p className="lm-small lm-muted">
                      {[w.city, years(w.experience)].filter(Boolean).join(" · ")}
                    </p>
                    {w.fees && <p className="lm-small lm-truncate">Fees: {w.fees}</p>}
                    <div className="lm-wakeel-foot">
                      <Rating wakeel={w} />
                      <span className="lm-link lm-small">View profile</span>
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

const COMMUNICATION: [string, string, string][] = [
  ["chat", "LegalMind chat", "Message securely in your workspace"],
  ["phone", "Phone call", "Speak by phone"],
  ["video", "Video call", "Meet online"],
  ["in_person", "In person", "Meet at the Wakeel's office"],
  ["email", "Email", "Correspond by email"],
];

export function HireForm({ wakeelId }: { wakeelId: string }) {
  const wakeel = useData<Wakeel>("/wakeels/" + wakeelId);
  const toast = useToast();
  const [created, setCreated] = useState<HiringRequest | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const crumbs = [
    { label: "Find a Wakeel", href: "/wakeels" },
    { label: wakeel.data?.name || "Wakeel", href: "/wakeels/" + wakeelId },
    { label: "Hire" },
  ];
  if (created)
    return (
      <>
        <PageHeader title="Request sent" breadcrumbs={crumbs} />
        <Card>
          <div className="lm-stack">
            <Alert tone="success" title={`Your hiring request was sent to ${wakeel.data?.name || "the Wakeel"}`}>
              You will be notified when they respond. You can keep talking in your conversation meanwhile.
            </Alert>
            <p className="lm-muted">
              Supporting documents help the Wakeel assess your matter. They are private to the two of you.
            </p>
            {uploaded.length > 0 && (
              <ul className="lm-checklist">
                {uploaded.map((name, index) => (
                  <li key={index}>
                    <Icon name="check" size={15} />
                    {name}
                  </li>
                ))}
              </ul>
            )}
            <div className="lm-form-actions">
              <Button variant="secondary" icon="upload" onClick={() => setUploading(true)}>
                Add supporting documents
              </Button>
              <Button href={"/hiring/" + created.id} iconRight="arrowRight">
                View request
              </Button>
            </div>
          </div>
        </Card>
        <UploadDialog
          open={uploading}
          onClose={() => setUploading(false)}
          path={"/hiring-requests/" + created.id + "/documents"}
          onDone={(file) => setUploaded((all) => [...all, file.title || file.filename])}
        />
      </>
    );
  return (
    <>
      <PageHeader
        title="Hire a Wakeel"
        breadcrumbs={crumbs}
        subtitle="Describe what you need. The Wakeel can accept, decline or discuss the request with you first."
      />
      <DataState result={wakeel} skeleton={<Skeleton rows={5} />}>
        {(w) => (
          <div className="lm-stack">
            <div className="lm-card">
              <div className="lm-list-item">
                <Avatar name={w.name} />
                <span className="lm-list-main">
                  <span className="lm-list-title">{w.name}</span>
                  <span className="lm-list-meta">
                    {[w.specialization, w.city, years(w.experience)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Badge tone="success">Verified</Badge>
              </div>
            </div>
            <Card title="Your request">
              <Form
                submit="Send hiring request"
                onSubmit={async (form) => {
                  const budget = optional(form, "budget");
                  const request = await api<HiringRequest>("/hiring-requests", {
                    wakeel_id: wakeelId,
                    category: text(form, "category"),
                    requirements: text(form, "requirements"),
                    description: text(form, "description"),
                    communication: text(form, "communication") || "chat",
                    budget: budget === null ? null : Number(budget).toFixed(2),
                    notes: text(form, "notes"),
                  });
                  toast.success("Hiring request sent.");
                  setCreated(request);
                }}
                secondary={
                  <Button variant="ghost" href={"/wakeels/" + wakeelId}>
                    Cancel
                  </Button>
                }
              >
                <Field label="Service category" name="category" options={CASE_CATEGORIES} />
                <Field
                  label="Legal assistance required"
                  name="requirements"
                  rows={3}
                  minLength={10}
                  maxLength={6000}
                  placeholder="e.g. Representation in a property boundary dispute before the civil court"
                  hint="What do you need the Wakeel to do?"
                />
                <Field
                  label="Describe your problem"
                  name="description"
                  rows={5}
                  minLength={10}
                  maxLength={8000}
                  hint="Key facts, dates and people involved. Do not include passwords or bank PINs."
                />
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="lm-small lm-strong" style={{ marginBottom: 6, padding: 0 }}>
                    Preferred communication
                  </legend>
                  <div className="lm-choice-grid">
                    {COMMUNICATION.map(([value, label, hint], index) => (
                      <label className="lm-choice" key={value}>
                        <input type="radio" name="communication" value={value} defaultChecked={index === 0} />
                        {label}
                        <small>{hint}</small>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="lm-form-grid">
                  <Field
                    label="Proposed budget (PKR)"
                    name="budget"
                    type="number"
                    required={false}
                    max={9999999999}
                    hint="Indicative only. Fees are agreed separately for each case."
                  />
                </div>
                <Field label="Additional notes" name="notes" rows={3} required={false} maxLength={4000} />
              </Form>
            </Card>
          </div>
        )}
      </DataState>
    </>
  );
}

/**
 * TEMPORARY compatibility export: agreement-pages.tsx still re-exports this
 * until the agreements screens define their own PreparationForm. Remove then.
 */
export function PreparationForm({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  return (
    <>
      <PageHeader title="Request a service agreement" subtitle="Describe what the agreement should cover. Your Wakeel prepares it for your review." />
      <Card>
        <Form
          submit="Send request"
          onSubmit={async (form) => {
            await api("/preparations", {
              conversation_id: conversationId,
              title: text(form, "title"),
              requirements: text(form, "requirements"),
            });
            router.push("/agreements");
          }}
        >
          <Field label="Request title" name="title" minLength={3} maxLength={180} />
          <Field label="Requirements and background" name="requirements" rows={6} minLength={10} />
        </Form>
      </Card>
    </>
  );
}
