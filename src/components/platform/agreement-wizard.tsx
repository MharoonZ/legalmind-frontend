"use client";
/** Guided service-agreement drafting with private, auto-saved, resumable drafts. */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api, errorMessage, type Agreement, type Terms } from "@/lib/platform";
import {
  Alert,
  Button,
  Card,
  ErrorState,
  Field,
  Form,
  PageHeader,
  PageSkeleton,
  Steps,
  useToast,
} from "./ui";
import { SERVICE_CLAUSES, termFields } from "./agreement-pages";
import { DocumentSheet } from "./multiparty";

const groups = [
  ["title", "description", "scope", "deliverables"],
  ["fees", "currency", "payment_terms", "start_date", "completion_date"],
  [
    "user_responsibilities",
    "wakeel_responsibilities",
    "conditions",
    "required_documents",
    "other_terms",
  ],
] as const;
const steps = ["Purpose and scope", "Fees and dates", "Responsibilities", "Review"];
const SHORT = ["title", "fees", "start_date", "completion_date"];
type Draft = {
  preparation_id?: string | null;
  case_id?: string | null;
  revision: number;
  terms: Partial<Terms>;
};

export function AgreementWizard({
  conversationId,
  preparationId,
}: {
  conversationId: string;
  preparationId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Partial<Terms>>({ currency: "PKR" });
  const [ready, setReady] = useState(false),
    [step, setStep] = useState(0),
    [loadError, setLoadError] = useState(""),
    [saveError, setSaveError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState("");
  const revision = useRef(0),
    last = useRef(""),
    pending = useRef<Promise<void> | null>(null),
    submitting = useRef(false);
  const current = useRef(values),
    context = useRef({
      preparation_id: preparationId || (null as string | null),
      case_id: null as string | null,
    });
  useEffect(() => {
    current.current = values;
  }, [values]);
  useEffect(() => {
    const controller = new AbortController();
    api<Draft>("/agreement-drafts/" + conversationId, undefined, controller.signal)
      .then((d) => {
        context.current = {
          preparation_id: preparationId || d.preparation_id || null,
          case_id:
            new URLSearchParams(window.location.search).get("case") || d.case_id || null,
        };
        const initial = { currency: "PKR", ...d.terms };
        revision.current = d.revision;
        last.current = JSON.stringify(initial);
        setValues(initial);
        setLoadError("");
        setReady(true);
        setSaved(d.revision ? "Draft restored" : "");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(e));
      });
    return () => controller.abort();
  }, [conversationId, preparationId, attempt]);

  async function save() {
    if (pending.current) await pending.current.catch(() => {});
    const snapshot = current.current,
      serialized = JSON.stringify(snapshot);
    if (last.current === serialized) return;
    setSaved("Saving…");
    const job = api<Draft>("/agreement-drafts/" + conversationId, {
      ...context.current,
      revision: revision.current,
      terms: snapshot,
    })
      .then((d) => {
        revision.current = d.revision;
        last.current = serialized;
        setSaveError("");
        setSaved("Draft saved");
      })
      .catch((e) => {
        setSaved("");
        // 409: the draft was edited in another tab; saving again would overwrite it.
        setSaveError(
          e instanceof ApiError && e.status === 409
            ? "This draft changed in another tab. Reload the page before editing."
            : "Your draft could not be saved. " + errorMessage(e),
        );
        throw e;
      });
    pending.current = job;
    try {
      await job;
    } finally {
      if (pending.current === job) pending.current = null;
    }
  }
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (!ready || submitting.current) return;
    const timer = setTimeout(() => {
      void saveRef.current().catch(() => {});
    }, 1000);
    return () => clearTimeout(timer);
  }, [values, ready]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(current.current) !== last.current && !submitting.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <>
      <PageHeader
        title="Prepare a service agreement"
        subtitle="Build the terms step by step. The draft is private to you until you send the agreement to your client."
        breadcrumbs={[
          { label: "Agreements", href: "/agreements" },
          { label: "Prepare a service agreement" },
        ]}
        actions={
          saved && (
            <span className="lm-small lm-subtle" role="status">
              {saved}
            </span>
          )
        }
      />
      {!ready ? (
        loadError ? (
          <Card>
            <ErrorState message={loadError} onRetry={() => setAttempt((n) => n + 1)} />
          </Card>
        ) : (
          <PageSkeleton />
        )
      ) : (
        <>
          <Steps steps={steps} current={step} />
          {saveError && (
            <div style={{ marginBottom: 16 }}>
              <Alert
                tone="danger"
                title="Draft not saved"
                action={
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() => void save().catch(() => {})}
                  >
                    Retry
                  </Button>
                }
              >
                {saveError}
              </Alert>
            </div>
          )}
          <Card title={steps[step]}>
            <Form
              key={step}
              submit={step === 3 ? "Create agreement draft" : "Continue"}
              secondary={
                step > 0 ? (
                  <Button variant="secondary" icon="arrowLeft" onClick={() => setStep(step - 1)}>
                    Back
                  </Button>
                ) : undefined
              }
              onSubmit={async () => {
                if (
                  step === 1 &&
                  values.start_date &&
                  values.completion_date &&
                  values.completion_date < values.start_date
                )
                  throw new Error("Completion date must be on or after the start date.");
                await save();
                if (step < 3) {
                  setStep(step + 1);
                  window.scrollTo({ top: 0 });
                  return;
                }
                submitting.current = true;
                try {
                  const item = await api<Agreement>("/agreements", {
                    conversation_id: conversationId,
                    ...context.current,
                    terms: values,
                  });
                  toast.success("Agreement draft created. Send it when you are ready.");
                  router.push("/agreements/" + item.id);
                } catch (e) {
                  submitting.current = false;
                  // Return to the step that owns the rejected field.
                  if (e instanceof ApiError && Object.keys(e.fields).length) {
                    const field = Object.keys(e.fields)[0];
                    const target = groups.findIndex((group) =>
                      (group as readonly string[]).includes(field),
                    );
                    if (target >= 0) setStep(target);
                    const label = termFields.find(([key]) => key === field)?.[1] || field;
                    throw new Error(label + ": " + e.fields[field]);
                  }
                  throw e;
                }
              }}
            >
              {step < 3 ? (
                <div
                  className="lm-form-grid"
                  onChange={(e) => {
                    const input = e.target as HTMLInputElement;
                    if (!input.name) return;
                    const next = { ...current.current, [input.name]: input.value };
                    current.current = next;
                    setValues(next);
                  }}
                >
                  {termFields
                    .filter(([key]) => (groups[step] as readonly string[]).includes(key))
                    .map(([key, title]) =>
                      key === "currency" ? (
                        <Field
                          key={key}
                          name={key}
                          label="Currency"
                          value={values[key] || "PKR"}
                          options={["PKR", "USD"]}
                        />
                      ) : (
                        <Field
                          key={key}
                          name={key}
                          label={title}
                          value={values[key]}
                          type={key.endsWith("date") ? "date" : key === "fees" ? "number" : "text"}
                          rows={SHORT.includes(key) ? undefined : 3}
                          maxLength={key === "title" ? 180 : 5000}
                          minLength={key === "title" ? 3 : key === "description" ? 10 : undefined}
                          required={!["required_documents", "other_terms"].includes(key)}
                          full={!SHORT.includes(key)}
                        />
                      ),
                    )}
                </div>
              ) : (
                <>
                  <Alert tone="info" title="Review every clause">
                    This becomes version 1. It stays private until you send it to
                    your client from the agreement page.
                  </Alert>
                  <DocumentSheet
                    heading={values.title || ""}
                    kicker="Legal service agreement"
                    parties={[]}
                    clauses={SERVICE_CLAUSES}
                    terms={values}
                  />
                </>
              )}
            </Form>
          </Card>
        </>
      )}
    </>
  );
}
