"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api, type Agreement, type Terms } from "@/lib/platform";
import { Field, Form, Heading, State } from "./ui";
import { Breadcrumbs } from "./workflow-ui";
import { termFields } from "./agreement-pages";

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
const steps = [
  "Purpose and scope",
  "Fees and dates",
  "Responsibilities",
  "Review",
];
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
  const [values, setValues] = useState<Partial<Terms>>({ currency: "PKR" });
  const [ready, setReady] = useState(false),
    [step, setStep] = useState(0),
    [error, setError] = useState("");
  const [saved, setSaved] = useState("Loading draft…");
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
    api<Draft>(
      "/agreement-drafts/" + conversationId,
      undefined,
      controller.signal,
    )
      .then((d) => {
        context.current = {
          preparation_id: preparationId || d.preparation_id || null,
          case_id:
            new URLSearchParams(window.location.search).get("case") ||
            d.case_id ||
            null,
        };
        const initial = { currency: "PKR", ...d.terms };
        revision.current = d.revision;
        last.current = JSON.stringify(initial);
        setValues(initial);
        setReady(true);
        setSaved(d.revision ? "Draft restored" : "Draft ready");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [conversationId, preparationId]);

  async function save() {
    if (pending.current) await pending.current;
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
        setSaved("Draft saved");
      })
      .catch((e) => {
        setSaved("Draft could not be saved. Retry before leaving.");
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
      void saveRef.current().catch((e) => setError(e.message));
    }, 1000);
    return () => clearTimeout(timer);
  }, [values, ready]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (
        JSON.stringify(current.current) !== last.current &&
        !submitting.current
      ) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <>
      <Breadcrumbs section="agreements" title="Prepare agreement" />
      <Heading title="Prepare an agreement">
        <p>
          Build the terms together. Drafts are private until you share the
          agreement.
        </p>
      </Heading>
      <State error={error} loading={!ready && !error} />
      {ready && (
        <section className="lm-card lm-wizard">
          <ol className="lm-stepper">
            {steps.map((name, i) => (
              <li key={name} aria-current={i === step ? "step" : undefined}>
                <span>{i + 1}</span>
                {name}
              </li>
            ))}
          </ol>
          <progress aria-label="Agreement progress" value={step + 1} max={4} />
          <p className="lm-note" role="status">
            {saved}
          </p>
          {error && (
            <button
              className="lm-link"
              onClick={() => {
                setError("");
                void save().catch((e) => setError(e.message));
              }}
            >
              Retry saving
            </button>
          )}
          <Form
            key={step}
            submit={step === 3 ? "Create agreement draft" : "Continue"}
            onSubmit={async () => {
              if (
                step === 1 &&
                values.start_date &&
                values.completion_date &&
                values.completion_date < values.start_date
              )
                throw new Error(
                  "Completion date must be on or after the start date.",
                );
              await save();
              if (step < 3) {
                setStep(step + 1);
                return;
              }
              submitting.current = true;
              try {
                const item = await api<Agreement>("/agreements", {
                  conversation_id: conversationId,
                  ...context.current,
                  terms: values,
                });
                router.push("/agreements/" + item.id);
              } catch (e) {
                submitting.current = false;
                if (e instanceof ApiError && Object.keys(e.fields).length) {
                  const field = Object.keys(e.fields)[0];
                  const target = groups.findIndex((group) =>
                    (group as readonly string[]).includes(field),
                  );
                  if (target >= 0) setStep(target);
                  setError(e.fields[field]);
                }
                throw e;
              }
            }}
          >
            <h2>{steps[step]}</h2>
            {step < 3 ? (
              <div
                className="lm-form-grid"
                onChange={(e) => {
                  const input = e.target as HTMLInputElement;
                  const next = {
                    ...current.current,
                    [input.name]: input.value,
                  };
                  current.current = next;
                  setValues(next);
                }}
              >
                {termFields
                  .filter(([key]) =>
                    (groups[step] as readonly string[]).includes(key),
                  )
                  .map(([key, title]) =>
                    key === "currency" ? (
                      <label className="lm-field" key={key}>
                        Currency
                        <select name={key} defaultValue={values[key] || "PKR"}>
                          <option>PKR</option>
                          <option>USD</option>
                        </select>
                      </label>
                    ) : (
                      <Field
                        key={key}
                        name={key}
                        label={title}
                        value={values[key]}
                        type={
                          key.endsWith("date")
                            ? "date"
                            : key === "fees"
                              ? "number"
                              : "text"
                        }
                        rows={
                          [
                            "title",
                            "fees",
                            "start_date",
                            "completion_date",
                          ].includes(key)
                            ? undefined
                            : 3
                        }
                        maxLength={key === "title" ? 180 : 5000}
                        minLength={key === "title" ? 3 : undefined}
                        required={
                          !["required_documents", "other_terms"].includes(key)
                        }
                      />
                    ),
                  )}
              </div>
            ) : (
              <>
                <p>
                  Review every field before creating the version your client
                  will see.
                </p>
                <dl className="lm-review">
                  {termFields.map(([key, title]) => (
                    <div key={key}>
                      <dt>{title}</dt>
                      <dd>{values[key] || "None specified"}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {step > 0 && (
              <button
                type="button"
                className="lm-button secondary"
                onClick={() => setStep(step - 1)}
              >
                Previous step
              </button>
            )}
          </Form>
        </section>
      )}
    </>
  );
}
