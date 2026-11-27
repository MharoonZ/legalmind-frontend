"use client";
/**
 * Cases: list, proposal wizard and the case record (overview, discussion,
 * documents, fees and payments, timeline). Every action shown here is taken
 * from the API's `actions` list; the server re-checks each one.
 */
import {
  createContext,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  api,
  ApiError,
  CASE_CATEGORIES,
  date,
  day,
  errorMessage,
  money,
  relative,
  title as titleCase,
  type Case,
  type CaseFee,
  type CasePayment,
  type Relationship,
} from "@/lib/platform";
import { useSession } from "./session";
import { Thread } from "./thread";
import { DocumentList, RatingDialog, UploadDialog } from "./documents-ui";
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
  PageSkeleton,
  SearchInput,
  Stars,
  Stat,
  StatusBadge,
  Steps,
  Tabs,
  Timeline,
  optional,
  statusLabel,
  text,
  useAction,
  useData,
  useDebounced,
  useTab,
  useToast,
  type TimelineEntry,
  type Tone,
} from "./ui";

const humanise = (key: string) => titleCase(key);
const FEE_TYPES: [string, string, string][] = [
  ["FIXED", "Fixed fee", "One agreed amount for the whole matter"],
  ["HOURLY", "Hourly", "Billed for the time spent"],
  ["MILESTONE", "Milestone", "Paid in stages as work is delivered"],
  ["OTHER", "Other", "Describe the arrangement in the notes"],
];
const feeTypeLabel = (value?: string) =>
  FEE_TYPES.find(([key]) => key === value)?.[1] || titleCase(value || "FIXED");

/* ------------------------------------------------------------------ list */
const STATUS_FILTERS: [string, string][] = [
  ["", "All statuses"],
  ["open", "Open"],
  ["DRAFT", "Drafts"],
  ["SUBMITTED", "Awaiting approval"],
  ["UNDER_DISCUSSION", "Under discussion"],
  ["CHANGES_REQUESTED", "Changes requested"],
  ["ACCEPTED", "Accepted"],
  ["ACTIVE", "Active"],
  ["IN_PROGRESS", "In progress"],
  ["ON_HOLD", "On hold"],
  ["COMPLETION_REQUESTED", "Completion requested"],
  ["COMPLETED", "Completed"],
  ["CLOSED", "Closed"],
  ["REJECTED", "Rejected"],
  ["CANCELLED", "Cancelled"],
];
export function Cases() {
  const { user } = useSession();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("updated");
  const q = useDebounced(query.trim());
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (sort !== "updated") params.set("sort", sort);
  const search = params.toString();
  const list = useData<Case[]>("/cases" + (search ? "?" + search : ""));
  const filtered = Boolean(q || status);
  return (
    <>
      <PageHeader
        title="Cases"
        subtitle="Each case is an independent legal matter with its own terms, fees, discussion and documents."
        actions={
          <Button href="/cases/new" icon="plus">
            New case
          </Button>
        }
      />
      <div className="lm-toolbar">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search by title or reference"
        />
        <select
          className="lm-input"
          aria-label="Filter by status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {STATUS_FILTERS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          className="lm-input"
          aria-label="Sort cases"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          <option value="updated">Recently updated</option>
          <option value="created">Newest first</option>
          <option value="title">Title A–Z</option>
          <option value="priority">Priority</option>
        </select>
      </div>
      <Card flush>
        <DataState
          result={list}
          skeleton={
            <div style={{ padding: 18 }}>
              <div className="lm-stack" role="status" aria-label="Loading">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="lm-skeleton row" />
                ))}
              </div>
            </div>
          }
          empty={
            filtered ? (
              <EmptyState icon="search" title="No cases match these filters">
                Try a different search term or status.
              </EmptyState>
            ) : (
              <EmptyState
                icon="briefcase"
                title="No cases yet"
                action={
                  <div className="lm-row" style={{ justifyContent: "center" }}>
                    <Button href="/workspaces" variant="secondary">
                      {user?.role === "wakeel" ? "My clients" : "My Wakeels"}
                    </Button>
                    {user?.role === "user" && (
                      <Button href="/wakeels">Find a Wakeel</Button>
                    )}
                  </div>
                }
              >
                Cases are opened inside an engagement between a client and a
                Wakeel. Once a hiring request is accepted, either of you can
                propose a case from the shared workspace.
              </EmptyState>
            )
          }
        >
          {(rows) => (
            <div className="lm-table-wrap">
              <table className="lm-table responsive">
                <thead>
                  <tr>
                    <th>Case</th>
                    <th>{user?.role === "wakeel" ? "Client" : "Wakeel"}</th>
                    <th>Priority</th>
                    <th className="num">Fee</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td data-label="Case">
                        <span className="lm-case-cell">
                          <Link className="lm-row-link" href={"/cases/" + row.id}>
                            {row.title}
                          </Link>
                          <span className="lm-tiny lm-subtle">
                            {[row.category, row.reference_number]
                              .filter(Boolean)
                              .join(" · ") || "General matter"}
                          </span>
                        </span>
                      </td>
                      <td data-label={user?.role === "wakeel" ? "Client" : "Wakeel"}>
                        {row.peer_name || <span className="lm-subtle">Unassigned</span>}
                      </td>
                      <td data-label="Priority">
                        {row.priority === "HIGH" || row.priority === "URGENT" ? (
                          <StatusBadge status={row.priority} />
                        ) : (
                          <span className="lm-subtle">
                            {titleCase(row.priority || "NORMAL")}
                          </span>
                        )}
                      </td>
                      <td data-label="Fee" className="num">
                        {row.agreed_fee != null ? (
                          money(row.agreed_fee, row.currency)
                        ) : row.proposed_fee != null ? (
                          <span className="lm-subtle">
                            {money(row.proposed_fee, row.currency)} proposed
                          </span>
                        ) : (
                          <span className="lm-subtle">—</span>
                        )}
                      </td>
                      <td data-label="Payment">
                        {row.agreed_fee != null && row.payment_status ? (
                          <StatusBadge status={row.payment_status} />
                        ) : (
                          <span className="lm-subtle">—</span>
                        )}
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={row.status} />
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
        <More {...list} />
      </Card>
    </>
  );
}

/* ---------------------------------------------------------------- wizard */
type Values = Record<string, string>;
type FieldSpec = [key: string, label: string, kind?: "date" | "long"];
/** Extra questions that depend on the kind of matter. Stored in `details`. */
const CATEGORY_FIELDS: Record<string, FieldSpec[]> = {
  "Property dispute": [
    ["property_address", "Property address"],
    ["property_type", "Property type"],
    ["ownership_documents", "Ownership documents held", "long"],
  ],
  "Family dispute": [
    ["marriage_date", "Date of marriage", "date"],
    ["children_involved", "Children involved"],
    ["relief_sought", "Relief sought", "long"],
  ],
  "Divorce matter": [
    ["marriage_date", "Date of marriage", "date"],
    ["children_involved", "Children involved"],
    ["relief_sought", "Relief sought", "long"],
  ],
  "Criminal matter": [
    ["fir_number", "FIR number"],
    ["police_station", "Police station"],
    ["offence_sections", "Offence sections"],
  ],
  "Employment dispute": [
    ["employer_name", "Employer"],
    ["employment_period", "Period of employment"],
  ],
  "Money recovery": [
    ["amount_claimed", "Amount claimed"],
    ["counterparty", "Owed by"],
  ],
  "Consumer complaint": [
    ["amount_claimed", "Amount claimed"],
    ["counterparty", "Seller or service provider"],
  ],
  "Business dispute": [
    ["company_name", "Company or business name"],
    ["contract_reference", "Contract reference"],
  ],
  "Inheritance dispute": [
    ["deceased_name", "Name of the deceased"],
    ["heirs", "Legal heirs", "long"],
  ],
  "Legal notice": [
    ["recipient", "Notice recipient"],
    ["notice_subject", "Subject of the notice"],
  ],
};
const GENERAL_DETAILS = [
  "additional_participants",
  "representatives",
  "expectations",
  "desired_outcome",
  "background",
  "notes",
];
/** Financial notes travel as top-level fields but are stored inside details. */
const FINANCE_DETAILS = ["advance_payment", "payment_schedule", "expenses", "payment_notes"];
const WIZARD_STEPS = ["Basics", "Parties & venue", "Fees & dates", "Review"];
const STEP_OF: Record<string, number> = {
  relationship_id: 0,
  title: 0,
  category: 0,
  subcategory: 0,
  priority: 0,
  description: 0,
  legal_issue: 0,
  jurisdiction: 1,
  court: 1,
  reference_number: 1,
  opposing_party: 1,
  details: 1,
  fee_type: 2,
  proposed_fee: 2,
  currency: 2,
  advance_payment: 2,
  payment_schedule: 2,
  expenses: 2,
  payment_notes: 2,
  proposed_start: 2,
  expected_completion: 2,
  important_date: 2,
  reason: 3,
};
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

function validateStep(step: number, v: Values, needsEngagement: boolean) {
  const errors: Values = {};
  const long = (key: string, max: number) => {
    if ((v[key] || "").length > max)
      errors[key] = `Please keep this under ${max.toLocaleString()} characters.`;
  };
  if (step === 0) {
    if (needsEngagement && !v.relationship_id)
      errors.relationship_id = "Choose the engagement this case belongs to.";
    if ((v.title || "").trim().length < 3)
      errors.title = "Enter a case title of at least 3 characters.";
    if (!v.category) errors.category = "Choose a case category.";
    if ((v.description || "").trim().length < 5)
      errors.description = "Describe the matter in at least 5 characters.";
    long("description", 8000);
    long("legal_issue", 4000);
  } else if (step === 1) {
    for (const key of ["additional_participants", "representatives"]) long(key, 4000);
    for (const [key] of CATEGORY_FIELDS[v.category] || []) long(key, 4000);
  } else if (step === 2) {
    const fee = (v.proposed_fee || "").trim();
    const advance = (v.advance_payment || "").trim();
    if (fee && !MONEY.test(fee))
      errors.proposed_fee = "Enter an amount of 0 or more, with at most 2 decimals.";
    if (advance && !MONEY.test(advance))
      errors.advance_payment = "Enter an amount of 0 or more, with at most 2 decimals.";
    else if (advance && !fee)
      errors.advance_payment = "Enter the proposed fee before an advance payment.";
    else if (advance && MONEY.test(fee) && Number(advance) > Number(fee))
      errors.advance_payment = "The advance payment cannot exceed the proposed fee.";
    if (
      v.proposed_start &&
      v.expected_completion &&
      v.expected_completion < v.proposed_start
    )
      errors.expected_completion =
        "Expected completion must be on or after the proposed start date.";
    for (const key of ["payment_schedule", "expenses", "payment_notes"]) long(key, 2000);
  } else {
    for (const key of ["expectations", "desired_outcome", "background", "notes"])
      long(key, 4000);
    long("reason", 2000);
  }
  return errors;
}

const WizardContext = createContext<{
  values: Values;
  errors: Values;
  set: (key: string, value: string) => void;
}>({ values: {}, errors: {}, set: () => {} });
/** Controlled field bound to the wizard state, with the kit's field markup. */
function Input({
  name,
  label,
  type = "text",
  rows,
  options,
  required,
  hint,
  full,
  placeholder,
  maxLength,
}: {
  name: string;
  label: string;
  type?: string;
  rows?: number;
  options?: readonly (string | readonly [string, string])[];
  required?: boolean;
  hint?: string;
  full?: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const { values, errors, set } = useContext(WizardContext);
  const id = useId();
  const shared = {
    name,
    value: values[name] || "",
    "aria-invalid": Boolean(errors[name]) || undefined,
    "aria-describedby": errors[name] ? id : undefined,
    "aria-required": required || undefined,
  };
  return (
    <label className={"lm-field" + (full ? " full" : "")}>
      <span>
        {label}
        {!required && <span className="lm-optional">(optional)</span>}
      </span>
      {options ? (
        <select {...shared} onChange={(event) => set(name, event.target.value)}>
          <option value="">{required ? "Select…" : "—"}</option>
          {options.map((option) => {
            const [value, text] = typeof option === "string" ? [option, option] : option;
            return (
              <option key={value} value={value}>
                {text}
              </option>
            );
          })}
        </select>
      ) : rows ? (
        <textarea
          {...shared}
          rows={rows}
          maxLength={maxLength || 4000}
          placeholder={placeholder}
          onChange={(event) => set(name, event.target.value)}
        />
      ) : (
        <input
          {...shared}
          type={type}
          maxLength={maxLength || 200}
          placeholder={placeholder}
          inputMode={type === "money" ? "decimal" : undefined}
          onChange={(event) => set(name, event.target.value)}
        />
      )}
      {hint && !errors[name] && <span className="lm-hint">{hint}</span>}
      {errors[name] && (
        <span id={id} className="lm-error" role="alert">
          {errors[name]}
        </span>
      )}
    </label>
  );
}

function initialValues(existing?: Case, relationshipId?: string): Values {
  if (!existing)
    return {
      relationship_id: relationshipId || "",
      priority: "NORMAL",
      fee_type: "FIXED",
      currency: "PKR",
    };
  const details = existing.details || {};
  return {
    relationship_id: existing.relationship_id || "",
    title: existing.title,
    category: existing.category || "",
    subcategory: existing.subcategory || "",
    priority: existing.priority || "NORMAL",
    description: existing.description,
    legal_issue: existing.legal_issue || "",
    jurisdiction: existing.jurisdiction || "",
    court: existing.court || "",
    reference_number: existing.reference_number || "",
    opposing_party: existing.opposing_party || "",
    fee_type: existing.fee_type || "FIXED",
    proposed_fee:
      existing.proposed_fee != null ? String(Number(existing.proposed_fee)) : "",
    currency: existing.currency || "PKR",
    proposed_start: existing.proposed_start || "",
    expected_completion: existing.expected_completion || "",
    important_date: existing.important_date || "",
    ...details,
  };
}

export function CaseWizard({
  relationshipId,
  caseId,
}: {
  relationshipId?: string;
  caseId?: string;
}) {
  const existing = useData<Case>(caseId ? "/cases/" + caseId : null);
  const engagements = useData<Relationship[]>(
    caseId ? null : "/relationships?status=open",
  );
  const { user } = useSession();
  const crumbs = [
    { label: "Cases", href: "/cases" },
    ...(caseId && existing.data
      ? [{ label: existing.data.title, href: "/cases/" + caseId }]
      : []),
    { label: caseId ? "Edit proposal" : "New case" },
  ];
  const header = (
    <PageHeader
      breadcrumbs={crumbs}
      title={caseId ? "Edit case proposal" : "Propose a new case"}
      subtitle={
        caseId
          ? "Update the terms. The other party reviews and approves the revised proposal."
          : "Describe the matter and the terms you propose. The case starts once the other party accepts."
      }
    />
  );
  if (caseId)
    return (
      <>
        {header}
        <DataState result={existing} skeleton={<PageSkeleton />}>
          {(row) =>
            row.actions?.includes("revise") ? (
              <WizardForm key={row.id} existing={row} />
            ) : (
              <Card>
                <EmptyState
                  icon="lock"
                  title="This case can no longer be edited"
                  action={
                    <Button href={"/cases/" + row.id} variant="secondary">
                      Back to the case
                    </Button>
                  }
                >
                  Case terms can be revised only while the proposal is a draft
                  or under review.
                </EmptyState>
              </Card>
            )
          }
        </DataState>
      </>
    );
  return (
    <>
      {header}
      <DataState result={engagements} skeleton={<PageSkeleton />}>
        {(rows) => {
          const active = rows.filter((row) => row.status === "ACTIVE");
          if (!active.length)
            return (
              <Card>
                <EmptyState
                  icon="handshake"
                  title="You need an active engagement first"
                  action={
                    <div className="lm-row" style={{ justifyContent: "center" }}>
                      <Button href="/hiring" variant="secondary">
                        Hiring requests
                      </Button>
                      {user?.role === "user" && (
                        <Button href="/wakeels">Find a Wakeel</Button>
                      )}
                    </div>
                  }
                >
                  {user?.role === "wakeel"
                    ? "Cases are opened with a client who has hired you. Accept a hiring request to start an engagement."
                    : "Cases are opened with a Wakeel you have hired. Send a hiring request and, once it is accepted, propose your case here."}
                </EmptyState>
              </Card>
            );
          return (
            <WizardForm
              engagements={active}
              relationshipId={
                active.some((row) => row.id === relationshipId)
                  ? relationshipId
                  : active.length === 1
                    ? active[0].id
                    : undefined
              }
            />
          );
        }}
      </DataState>
    </>
  );
}

function WizardForm({
  existing,
  engagements,
  relationshipId,
}: {
  existing?: Case;
  engagements?: Relationship[];
  relationshipId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Values>(() =>
    initialValues(existing, relationshipId),
  );
  const [errors, setErrors] = useState<Values>({});
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");
  const context = useMemo(
    () => ({
      values,
      errors,
      set: (key: string, value: string) => {
        setValues((current) => ({ ...current, [key]: value }));
        setErrors((current) => {
          if (!current[key]) return current;
          const next = { ...current };
          delete next[key];
          return next;
        });
      },
    }),
    [values, errors],
  );
  const categoryFields = CATEGORY_FIELDS[values.category] || [];
  const isDraft = existing?.status === "DRAFT";

  function go(next: number) {
    if (next > step) {
      const found = validateStep(step, values, !existing);
      setErrors(found);
      if (Object.keys(found).length) return;
    }
    setFailure("");
    setStep(next);
    window.scrollTo({ top: 0 });
  }
  function payload() {
    const trimmed = (key: string) => (values[key] || "").trim();
    const allowed = new Set([
      ...GENERAL_DETAILS,
      ...categoryFields.map(([key]) => key),
    ]);
    const details: Values = {};
    for (const key of allowed) if (trimmed(key)) details[key] = trimmed(key);
    return {
      title: trimmed("title"),
      category: values.category,
      subcategory: trimmed("subcategory"),
      description: trimmed("description"),
      legal_issue: trimmed("legal_issue"),
      priority: values.priority || "NORMAL",
      jurisdiction: trimmed("jurisdiction"),
      court: trimmed("court"),
      reference_number: trimmed("reference_number"),
      opposing_party: trimmed("opposing_party"),
      fee_type: values.fee_type || "FIXED",
      proposed_fee: trimmed("proposed_fee") || null,
      currency: values.currency || "PKR",
      advance_payment: trimmed("advance_payment") || null,
      payment_schedule: trimmed("payment_schedule"),
      expenses: trimmed("expenses"),
      payment_notes: trimmed("payment_notes"),
      proposed_start: values.proposed_start || null,
      expected_completion: values.expected_completion || null,
      important_date: values.important_date || null,
      details,
    };
  }
  async function submit(draft: boolean) {
    if (busy) return;
    // Re-check every step: values may have changed after it was first passed.
    for (let index = 0; index < WIZARD_STEPS.length; index++) {
      const found = validateStep(index, values, !existing);
      if (Object.keys(found).length) {
        setErrors(found);
        setStep(index);
        return;
      }
    }
    setBusy(draft ? "draft" : "submit");
    setFailure("");
    try {
      const saved = existing
        ? await api<Case>("/cases/" + existing.id + "/revise", {
            ...payload(),
            reason: (values.reason || "").trim(),
          })
        : await api<Case>("/cases", {
            ...payload(),
            relationship_id: values.relationship_id,
            draft,
          });
      toast.success(
        saved.status === "DRAFT"
          ? "Draft saved. Submit it when you are ready."
          : existing
            ? "Revised proposal sent for approval."
            : "Case proposal sent for approval.",
      );
      router.push("/cases/" + saved.id);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) {
        const mapped: Values = {};
        for (const [key, message] of Object.entries(error.fields))
          mapped[key in STEP_OF ? key : "details"] = message;
        setErrors(mapped);
        setStep(Math.min(...Object.keys(mapped).map((key) => STEP_OF[key] ?? 1)));
      }
      setFailure(errorMessage(error));
    } finally {
      setBusy("");
    }
  }

  const engagementName = engagements?.find(
    (row) => row.id === values.relationship_id,
  )?.peer_name;
  const review: [string, ReactNode][] = [
    ["Engagement", engagementName],
    ["Title", values.title],
    ["Category", [values.category, values.subcategory].filter(Boolean).join(" · ")],
    ["Priority", titleCase(values.priority || "NORMAL")],
    ["Description", values.description && <span className="lm-prose">{values.description}</span>],
    ["Legal issue", values.legal_issue && <span className="lm-prose">{values.legal_issue}</span>],
    ["Jurisdiction", values.jurisdiction],
    ["Court or authority", values.court],
    ["Reference number", values.reference_number],
    ["Opposing party", values.opposing_party],
    ["Additional participants", values.additional_participants],
    ["Authorized representatives", values.representatives],
    ...categoryFields.map(
      ([key, label, kind]): [string, ReactNode] => [
        label,
        kind === "date" && values[key] ? day(values[key]) : values[key],
      ],
    ),
    ["Fee type", feeTypeLabel(values.fee_type)],
    [
      "Proposed fee",
      values.proposed_fee ? money(values.proposed_fee, values.currency) : "Not proposed yet",
    ],
    ["Advance payment", values.advance_payment && money(values.advance_payment, values.currency)],
    ["Payment schedule", values.payment_schedule],
    ["Additional expenses", values.expenses],
    ["Payment notes", values.payment_notes],
    ["Proposed start", values.proposed_start && day(values.proposed_start)],
    ["Expected completion", values.expected_completion && day(values.expected_completion)],
    ["Next hearing / important date", values.important_date && day(values.important_date)],
  ];

  return (
    <WizardContext.Provider value={context}>
      <Steps steps={WIZARD_STEPS} current={step} />
      <form
        className="lm-card"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (step < WIZARD_STEPS.length - 1) go(step + 1);
        }}
      >
        <div className="lm-card-header">
          <h2>
            {
              [
                "About the matter",
                "Parties and venue",
                "Fees and dates",
                "Additional information and review",
              ][step]
            }
          </h2>
          <span className="lm-tiny lm-subtle">
            Step {step + 1} of {WIZARD_STEPS.length}
          </span>
        </div>
        <div className="lm-card-body lm-stack lm-tab-panel" key={step}>
          {step === 0 && (
            <div className="lm-form-grid">
              {engagements && (
                <Input
                  name="relationship_id"
                  label="Engagement"
                  required
                  full
                  options={engagements.map(
                    (row) =>
                      [
                        row.id,
                        (row.peer_name || "Engagement") +
                          (row.specialization ? " · " + row.specialization : ""),
                      ] as const,
                  )}
                  hint="The client–Wakeel engagement this case belongs to."
                />
              )}
              <Input
                name="title"
                label="Case title"
                required
                full
                maxLength={180}
                placeholder="e.g. Recovery of rent arrears for shop no. 4"
              />
              <Input name="category" label="Category" required options={CASE_CATEGORIES} />
              <Input name="subcategory" label="Subcategory" maxLength={80} />
              <Input
                name="priority"
                label="Priority"
                required
                options={[
                  ["LOW", "Low"],
                  ["NORMAL", "Normal"],
                  ["HIGH", "High"],
                  ["URGENT", "Urgent"],
                ]}
              />
              <span />
              <Input
                name="description"
                label="Description"
                required
                full
                rows={5}
                maxLength={8000}
                hint="What happened, and what help is needed."
              />
              <Input
                name="legal_issue"
                label="Legal issue"
                full
                rows={3}
                hint="The legal question or claim, if you know it."
              />
            </div>
          )}
          {step === 1 && (
            <>
              <div className="lm-form-grid">
                <Input name="jurisdiction" label="Location / jurisdiction" maxLength={160} placeholder="e.g. Lahore, Punjab" />
                <Input name="court" label="Relevant court or authority" maxLength={160} />
                <Input name="reference_number" label="Reference number" maxLength={80} hint="Court, FIR or file number, if one exists." />
                <Input name="opposing_party" label="Opposing party" maxLength={200} />
                <Input name="additional_participants" label="Additional participants" full rows={2} hint="Other people or organisations involved." />
                <Input name="representatives" label="Authorized representatives" full rows={2} hint="Anyone allowed to act on a party's behalf." />
              </div>
              {categoryFields.length > 0 && (
                <>
                  <hr className="lm-divider" />
                  <h3>{values.category} details</h3>
                  <div className="lm-form-grid">
                    {categoryFields.map(([key, label, kind]) => (
                      <Input
                        key={key}
                        name={key}
                        label={label}
                        type={kind === "date" ? "date" : "text"}
                        rows={kind === "long" ? 2 : undefined}
                        full={kind === "long"}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <fieldset className="lm-fieldset">
                <legend>Fee arrangement</legend>
                <div className="lm-choice-grid">
                  {FEE_TYPES.map(([value, label, hint]) => (
                    <label className="lm-choice" key={value}>
                      <input
                        type="radio"
                        name="fee_type"
                        value={value}
                        checked={(values.fee_type || "FIXED") === value}
                        onChange={() => context.set("fee_type", value)}
                      />
                      {label}
                      <small>{hint}</small>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="lm-form-grid">
                <Input
                  name="proposed_fee"
                  label={values.fee_type === "HOURLY" ? "Proposed hourly rate" : "Proposed fee"}
                  type="money"
                  maxLength={13}
                  placeholder="0.00"
                  hint="Leave empty to agree the fee later. The case becomes active only after a fee is agreed."
                />
                <Input
                  name="currency"
                  label="Currency"
                  required
                  options={[
                    ["PKR", "PKR — Pakistani rupee"],
                    ["USD", "USD — US dollar"],
                  ]}
                />
                <Input name="advance_payment" label="Advance payment" type="money" maxLength={13} placeholder="0.00" />
                <span />
                <Input name="payment_schedule" label="Payment schedule" full rows={2} maxLength={2000} placeholder="e.g. 50% in advance, balance on filing" />
                <Input name="expenses" label="Additional expenses" full rows={2} maxLength={2000} hint="Court fees, stamp duty, travel and similar costs." />
                <Input name="payment_notes" label="Payment notes" full rows={2} maxLength={2000} />
              </div>
              <hr className="lm-divider" />
              <div className="lm-form-grid">
                <Input name="proposed_start" label="Proposed start date" type="date" />
                <Input name="expected_completion" label="Expected completion" type="date" />
                <Input name="important_date" label="Next hearing / important date" type="date" />
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <div className="lm-form-grid">
                <Input name="expectations" label="Client expectations" full rows={2} />
                <Input name="desired_outcome" label="Desired outcome" full rows={2} />
                <Input name="background" label="Relevant background" full rows={3} />
                <Input name="notes" label="Additional notes" full rows={2} />
                {existing && !isDraft && (
                  <Input
                    name="reason"
                    label="What changed in this revision"
                    full
                    rows={2}
                    maxLength={2000}
                    hint="Shown to the other party in the case timeline."
                  />
                )}
              </div>
              <hr className="lm-divider" />
              <h3>Review your proposal</h3>
              <div className="lm-review">
                <KeyValue items={review} />
              </div>
              <Alert tone="info">
                {isDraft
                  ? "Saving keeps this as a private draft. Submit it from the case page when you are ready."
                  : "The other party can accept, request changes, discuss or reject this proposal. Nothing is binding until it is accepted."}
              </Alert>
            </>
          )}
          {failure && <Alert tone="danger">{failure}</Alert>}
        </div>
        <div className="lm-card-footer lm-wizard-footer">
          {step > 0 ? (
            <Button variant="secondary" icon="arrowLeft" onClick={() => go(step - 1)} disabled={Boolean(busy)}>
              Back
            </Button>
          ) : (
            <Button variant="ghost" href={existing ? "/cases/" + existing.id : "/cases"}>
              Cancel
            </Button>
          )}
          <span className="lm-grow" />
          {step < WIZARD_STEPS.length - 1 ? (
            <Button type="submit" iconRight="arrowRight">
              Continue
            </Button>
          ) : existing ? (
            <Button busy={busy === "submit"} onClick={() => void submit(false)}>
              {isDraft ? "Save draft" : "Send revised proposal"}
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                busy={busy === "draft"}
                disabled={busy === "submit"}
                onClick={() => void submit(true)}
              >
                Save as draft
              </Button>
              <Button
                busy={busy === "submit"}
                disabled={busy === "draft"}
                onClick={() => void submit(false)}
              >
                Submit proposal
              </Button>
            </>
          )}
        </div>
      </form>
    </WizardContext.Provider>
  );
}

/* ---------------------------------------------------------------- detail */
type Prompt = {
  action: string;
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  reason?: { label: string; required?: boolean; minLength?: number; placeholder?: string };
};
const CASE_TABS = ["overview", "discussion", "documents", "fees", "timeline"];
const READ_ONLY = new Set(["REJECTED", "CANCELLED", "CLOSED"]);

/** What the current status means and who is expected to act. */
function explain(row: Case, userId: string): { tone: "info" | "warning" | "success" | "danger" | "neutral"; title: string; text: string } {
  const proposer = row.proposed_by === userId;
  const wakeel = row.wakeel_id === userId;
  const other = (row.people || {})[wakeel ? row.user_id : row.wakeel_id] || "the other party";
  switch (row.status) {
    case "DRAFT":
      return { tone: "neutral", title: "Private draft", text: "Only you can see this draft. Submit it to send the proposal for approval." };
    case "SUBMITTED":
      return proposer
        ? { tone: "info", title: "Awaiting approval", text: `${other} is reviewing your proposal. You can still edit or cancel it.` }
        : { tone: "warning", title: "Your approval is needed", text: `${other} proposed this case. Accept it, ask for changes, open a discussion or reject it.` };
    case "UNDER_DISCUSSION":
      return proposer
        ? { tone: "info", title: "Under discussion", text: `${other} wants to discuss the terms. Use the Discussion tab, then revise the proposal if needed.` }
        : { tone: "warning", title: "Under discussion", text: "Discuss the terms, then accept, request changes, propose your own revision or reject." };
    case "CHANGES_REQUESTED":
      return proposer
        ? { tone: "warning", title: "Changes requested", text: "Review the request in the timeline, edit the proposal and send it again." }
        : { tone: "info", title: "Changes requested", text: `Waiting for ${other} to revise the proposal.` };
    case "ACCEPTED":
      return row.agreed_fee == null
        ? { tone: "warning", title: "Accepted — fee not agreed yet", text: "Agree a fee in Fees & payments. The Wakeel can then mark the case active." }
        : { tone: "success", title: "Accepted", text: wakeel ? "Mark the case active when work begins." : "Your Wakeel will mark the case active when work begins." };
    case "COMPLETION_REQUESTED":
      return wakeel
        ? { tone: "info", title: "Completion requested", text: "Waiting for your client to confirm completion or raise a concern." }
        : { tone: "warning", title: "Please confirm completion", text: "Your Wakeel reports this case as complete. Review the summary, then confirm or raise a concern." };
    case "COMPLETED":
      return { tone: "success", title: "Completed", text: "The work is confirmed complete. Either party can close the case; all records are preserved." };
    case "CLOSED":
      return { tone: "neutral", title: "Closed", text: "This case is closed. Its messages, documents and fee history remain available." };
    case "REJECTED":
      return { tone: "danger", title: "Rejected", text: "This proposal was rejected. See the timeline for the reason." };
    case "CANCELLED":
      return { tone: "neutral", title: "Cancelled", text: "This proposal was cancelled before work began." };
    case "AWAITING_CLIENT_INFORMATION":
      return { tone: "warning", title: "Awaiting client information", text: wakeel ? "Waiting for your client to provide information or documents." : "Your Wakeel needs information or documents from you." };
    case "AWAITING_WAKEEL_ACTION":
      return { tone: wakeel ? "warning" : "info", title: "Awaiting Wakeel action", text: wakeel ? "The next step is with you." : "The next step is with your Wakeel." };
    case "ON_HOLD":
      return { tone: "warning", title: "On hold", text: "Work on this case is paused. See the latest update for details." };
    default:
      return { tone: "info", title: statusLabel(row.status), text: wakeel ? "Keep your client informed with updates, dates and documents." : "Your Wakeel is working on this case. Follow progress in the timeline." };
  }
}

export function CaseDetail({ id }: { id: string }) {
  const result = useData<Case>("/cases/" + id);
  return (
    <DataState result={result} skeleton={<PageSkeleton />}>
      {(row) => <CaseRecord row={row} reload={result.reload} />}
    </DataState>
  );
}

function CaseRecord({ row, reload }: { row: Case; reload: () => Promise<void> }) {
  const { user } = useSession();
  const toast = useToast();
  const { busy, run } = useAction();
  const [tab, setTab] = useTab(CASE_TABS);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [rating, setRating] = useState(false);
  const userId = user?.id || "";
  const actions = row.actions || [];
  const has = (action: string) => actions.includes(action);
  const people = row.people || {};
  const wakeel = row.wakeel_id === userId;
  const proposer = row.proposed_by === userId;
  const note = explain(row, userId);

  async function act(action: string, reason = "") {
    await api("/cases/" + row.id + "/actions", { action, reason });
    await reload();
  }
  const prompts: Record<string, Prompt> = {
    accept: {
      action: "accept",
      title: "Accept this case?",
      body:
        row.proposed_fee != null
          ? `Accepting also agrees the proposed fee of ${money(row.proposed_fee, row.currency)} (${feeTypeLabel(row.fee_type).toLowerCase()}).`
          : "No fee has been proposed yet. You can agree the fee afterwards; the case becomes active once a fee is agreed.",
      confirmLabel: "Accept case",
      reason: { label: "Note to the other party" },
    },
    request_changes: {
      action: "request_changes",
      title: "Request changes",
      body: "The proposer will be asked to revise and resubmit the case.",
      confirmLabel: "Request changes",
      reason: { label: "What should change?", required: true, minLength: 5 },
    },
    reject: {
      action: "reject",
      title: "Reject this case?",
      body: "The proposal will be closed. This cannot be undone; a new case can be proposed later.",
      confirmLabel: "Reject case",
      danger: true,
      reason: { label: "Reason for rejecting", required: true, minLength: 5 },
    },
    cancel: {
      action: "cancel",
      title: "Cancel this proposal?",
      body: "The proposal will be withdrawn. This cannot be undone.",
      confirmLabel: "Cancel proposal",
      danger: true,
      reason: { label: "Reason" },
    },
    request_completion: {
      action: "request_completion",
      title: "Request completion",
      body: "Your client will be asked to confirm that the work is complete.",
      confirmLabel: "Request completion",
      reason: {
        label: "Completion summary",
        required: true,
        minLength: 10,
        placeholder: "Summarise the outcome and the deliverables provided.",
      },
    },
    confirm_completion: {
      action: "confirm_completion",
      title: "Confirm completion?",
      body: "You confirm the work on this case is complete. You can rate the case afterwards.",
      confirmLabel: "Confirm completion",
    },
    raise_concern: {
      action: "raise_concern",
      title: "Raise a concern",
      body: "The case returns to In progress and your Wakeel is notified.",
      confirmLabel: "Raise concern",
      reason: { label: "What still needs attention?", required: true, minLength: 10 },
    },
    close: {
      action: "close",
      title: "Close this case?",
      body:
        row.status === "COMPLETED"
          ? "The case will be closed. Messages, documents and fee history are preserved."
          : "The engagement is ending. Closing records why this matter stops here; all records are preserved.",
      confirmLabel: "Close case",
      danger: row.status !== "COMPLETED",
      reason:
        row.status === "COMPLETED"
          ? { label: "Closing note" }
          : { label: "Why is this case being closed?", required: true, minLength: 10 },
    },
  };
  const ask = (name: string) => setPrompt(prompts[name]);

  const bar: ReactNode[] = [];
  if (has("submit"))
    bar.push(
      <Button key="submit" icon="send" busy={busy === "submit"} onClick={() => void run("submit", () => act("submit"), "Case proposal sent for approval.")}>
        Submit proposal
      </Button>,
    );
  if (has("accept"))
    bar.push(
      <Button key="accept" icon="check" onClick={() => ask("accept")}>
        Accept
      </Button>,
    );
  if (has("confirm_completion"))
    bar.push(
      <Button key="confirm" icon="check" onClick={() => ask("confirm_completion")}>
        Confirm completion
      </Button>,
    );
  if (has("request_completion"))
    bar.push(
      <Button key="complete" icon="checkCircle" onClick={() => ask("request_completion")}>
        Request completion
      </Button>,
    );
  if (row.can_rate)
    bar.push(
      <Button key="rate" icon="star" onClick={() => setRating(true)}>
        Rate this case
      </Button>,
    );
  if (has("request_changes"))
    bar.push(
      <Button key="changes" variant="secondary" onClick={() => ask("request_changes")}>
        Request changes
      </Button>,
    );
  if (has("discuss"))
    bar.push(
      <Button
        key="discuss"
        variant="secondary"
        icon="message"
        busy={busy === "discuss"}
        onClick={() =>
          void run("discuss", async () => {
            await act("discuss");
            setTab("discussion");
          })
        }
      >
        Discuss
      </Button>,
    );
  if (has("revise"))
    bar.push(
      <Button key="revise" variant="secondary" icon="pen" href={"/cases/" + row.id + "/edit"}>
        {proposer ? "Edit proposal" : "Propose changes"}
      </Button>,
    );
  if (has("raise_concern"))
    bar.push(
      <Button key="concern" variant="secondary" icon="flag" onClick={() => ask("raise_concern")}>
        Raise a concern
      </Button>,
    );
  if (has("close"))
    bar.push(
      <Button key="close" variant={row.status === "COMPLETED" ? "secondary" : "danger"} onClick={() => ask("close")}>
        Close case
      </Button>,
    );
  if (has("reject"))
    bar.push(
      <Button key="reject" variant="danger" onClick={() => ask("reject")}>
        Reject
      </Button>,
    );
  if (has("cancel"))
    bar.push(
      <Button key="cancel" variant="danger" onClick={() => ask("cancel")}>
        Cancel proposal
      </Button>,
    );

  const pendingFee = (row.fees || []).some(
    (fee) => fee.status === "PROPOSED" && fee.proposed_by !== userId,
  );
  const pendingPayments = wakeel
    ? (row.payments || []).filter((payment) => payment.status === "PENDING").length
    : 0;
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Cases", href: "/cases" }, { label: row.title }]}
        title={row.title}
        badge={
          <>
            <StatusBadge status={row.status} />
            {(row.priority === "HIGH" || row.priority === "URGENT") && (
              <StatusBadge status={row.priority} />
            )}
          </>
        }
        subtitle={
          [row.category, row.subcategory, row.reference_number && "Ref. " + row.reference_number]
            .filter(Boolean)
            .join(" · ") || undefined
        }
        actions={
          row.relationship_id ? (
            <Button variant="secondary" size="small" icon="users" href={"/workspaces/" + row.relationship_id}>
              Workspace
            </Button>
          ) : undefined
        }
      />
      {row.relationship_id && (
        <div className="lm-case-next lm-card">
          <div className="lm-case-next-text">
            <span className="lm-eyebrow">Next step</span>
            <strong>{note.title}</strong>
            <p className="lm-small lm-muted">{note.text}</p>
          </div>
          {bar.length > 0 && <div className="lm-case-next-actions">{bar}</div>}
        </div>
      )}
      {row.relationship_status && row.relationship_status !== "ACTIVE" && !READ_ONLY.has(row.status) && row.status !== "COMPLETED" && (
        <Alert tone="warning" title="The engagement is ending">
          {row.relationship_status === "ENDED"
            ? "This engagement has ended."
            : "A request to end this engagement is in progress. Complete, close or cancel this case so the engagement can end."}
        </Alert>
      )}
      <div style={{ height: 16 }} />
      <Tabs
        label="Case sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "discussion", label: "Discussion" },
          { id: "documents", label: "Documents", count: row.attachments?.length },
          { id: "fees", label: "Fees & payments", count: (pendingFee ? 1 : 0) + pendingPayments },
          { id: "timeline", label: "Timeline" },
        ]}
      />
      <div className="lm-tab-panel" key={tab} role="tabpanel">
        {tab === "overview" && <Overview row={row} userId={userId} reload={reload} />}
        {tab === "discussion" && (
          <section className="lm-card lm-case-thread">
            <Thread
              source={"/cases/" + row.id + "/messages"}
              emptyText="No messages in this case yet."
              placeholder="Write a message about this case…"
              disabled={
                !row.wakeel_id
                  ? "Case discussion opens once a Wakeel is assigned."
                  : row.status === "DRAFT"
                    ? "Submit the case to start its discussion."
                    : row.status === "REJECTED" || row.status === "CANCELLED"
                      ? "This case was " + row.status.toLowerCase() + ". Its discussion is read-only."
                      : undefined
              }
            />
          </section>
        )}
        {tab === "documents" && <CaseDocuments row={row} reload={reload} />}
        {tab === "fees" && <Finance row={row} userId={userId} reload={reload} />}
        {tab === "timeline" && <History row={row} />}
      </div>
      <ConfirmDialog
        open={Boolean(prompt)}
        onClose={() => setPrompt(null)}
        title={prompt?.title || ""}
        confirmLabel={prompt?.confirmLabel}
        danger={prompt?.danger}
        reason={prompt?.reason}
        onConfirm={async (reason) => {
          if (!prompt) return;
          await act(prompt.action, reason);
          toast.success(
            {
              accept: "Case accepted.",
              request_changes: "Change request sent.",
              reject: "Case rejected.",
              cancel: "Proposal cancelled.",
              request_completion: "Completion request sent to your client.",
              confirm_completion: "Completion confirmed.",
              raise_concern: "Your concern was sent to your Wakeel.",
              close: "Case closed.",
            }[prompt.action] || "Done.",
          );
        }}
      >
        {prompt?.body}
      </ConfirmDialog>
      <RatingDialog
        open={rating}
        onClose={() => setRating(false)}
        title="Rate this case"
        description={"Your rating of " + (people[row.wakeel_id] || "your Wakeel") + " for this case. It can be submitted once."}
        criteria={[
          ["professionalism", "Professionalism"],
          ["communication", "Communication"],
          ["responsiveness", "Responsiveness"],
          ["quality", "Quality of service"],
        ]}
        onSubmit={async (scores) => {
          await api("/cases/" + row.id + "/rating", scores);
          await reload();
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------- overview */
function Overview({ row, userId, reload }: { row: Case; userId: string; reload: () => Promise<void> }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [deadline, setDeadline] = useState(false);
  const people = row.people || {};
  const legacy = !row.relationship_id;
  const canUpdate = legacy ? !READ_ONLY.has(row.status) || (row.allowed_statuses || []).length > 0 : (row.actions || []).includes("update");
  const manages = userId === (row.wakeel_id || row.user_id);
  const canDeadline = legacy ? !READ_ONLY.has(row.status) : (row.actions || []).includes("add_deadline");
  const details = Object.entries(row.details || {});
  const finance = new Set(FINANCE_DETAILS);
  const statusOptions = [row.status, ...(row.allowed_statuses || []).filter((s) => s !== row.status)];
  const deadlines = row.deadlines || [];
  const today = new Date().toLocaleDateString("en-CA");
  return (
    <div className="lm-split">
      <div className="lm-stack">
        <Card title="About this case">
          <div className="lm-stack">
            <p className="lm-prose">{row.description}</p>
            {row.legal_issue && (
              <div>
                <h3 className="lm-case-label">Legal issue</h3>
                <p className="lm-prose">{row.legal_issue}</p>
              </div>
            )}
            <KeyValue
              items={[
                ["Category", [row.category, row.subcategory].filter(Boolean).join(" · ")],
                ["Priority", titleCase(row.priority || "NORMAL")],
                ["Jurisdiction", row.jurisdiction],
                ["Court or authority", row.court],
                ["Reference number", row.reference_number],
                ...details
                  .filter(([key]) => !finance.has(key))
                  .map(([key, value]): [string, ReactNode] => [
                    humanise(key),
                    /^\d{4}-\d{2}-\d{2}$/.test(value) ? day(value) : <span className="lm-prose">{value}</span>,
                  ]),
              ]}
            />
          </div>
        </Card>
        {row.completion_summary && (
          <Card title="Completion summary">
            <div className="lm-stack tight">
              <p className="lm-prose">{row.completion_summary}</p>
              <span className="lm-tiny lm-subtle">
                {row.completed_at
                  ? "Completion confirmed " + date(row.completed_at)
                  : "Awaiting the client's confirmation"}
                {row.closed_at ? " · Closed " + date(row.closed_at) : ""}
              </span>
            </div>
          </Card>
        )}
        {row.rating && (
          <Card title="Client rating">
            <div className="lm-stack tight">
              <div className="lm-row">
                <Stars value={row.rating.overall} />
                <span className="lm-strong">{row.rating.overall} / 5</span>
              </div>
              <KeyValue
                items={Object.entries(row.rating.scores || {}).map(
                  ([key, value]): [string, ReactNode] => [humanise(key), value + " / 5"],
                )}
              />
              {row.rating.body && <p className="lm-prose">{row.rating.body}</p>}
            </div>
          </Card>
        )}
        {canUpdate && (
          <Card title={manages ? "Post an update" : "Add a note"}>
            <Form
              key={(row.updates || []).length}
              submit={manages ? "Post update" : "Add note"}
              onSubmit={async (form) => {
                await api("/cases/" + row.id + "/updates", {
                  note: text(form, "note"),
                  status: manages ? text(form, "status") || row.status : row.status,
                  important_date: manages ? optional(form, "important_date") : row.important_date,
                });
                toast.success(manages ? "Update posted." : "Note added.");
                await reload();
              }}
            >
              {manages && (
                <div className="lm-form-grid">
                  <Field
                    name="status"
                    label="Status"
                    value={row.status}
                    options={statusOptions.map((s) => [s, statusLabel(s)] as const)}
                    hint={statusOptions.length > 1 ? undefined : "No status change is available right now."}
                  />
                  <Field
                    name="important_date"
                    label="Next hearing / important date"
                    type="date"
                    required={false}
                    value={row.important_date}
                  />
                </div>
              )}
              <Field
                name="note"
                label={manages ? "Update for the case record" : "Note"}
                rows={3}
                minLength={3}
                maxLength={8000}
                hint="Visible to both parties in the timeline."
              />
            </Form>
          </Card>
        )}
      </div>
      <div className="lm-stack">
        <Card title="Participants">
          <div className="lm-stack tight">
            {[
              [row.user_id, "Client"],
              [row.wakeel_id, "Wakeel"],
            ].map(([personId, role]) =>
              personId ? (
                <div className="lm-row nowrap" key={role}>
                  <Avatar name={people[personId] || role} />
                  <div className="lm-grow">
                    <div className="lm-strong lm-truncate">{people[personId] || role}</div>
                    <div className="lm-tiny lm-subtle">
                      {role}
                      {row.proposed_by === personId ? " · Proposed this case" : ""}
                    </div>
                  </div>
                </div>
              ) : null,
            )}
            {!row.wakeel_id && <p className="lm-small lm-muted">No Wakeel is assigned yet.</p>}
            {row.opposing_party && (
              <>
                <hr className="lm-divider" />
                <KeyValue items={[["Opposing party", row.opposing_party]]} />
              </>
            )}
          </div>
        </Card>
        <Card title="Key dates">
          <KeyValue
            items={[
              ["Created", row.created_at && day(row.created_at)],
              ["Proposed start", row.proposed_start && day(row.proposed_start)],
              ["Agreed start", row.agreed_start && day(row.agreed_start)],
              ["Expected completion", row.expected_completion && day(row.expected_completion)],
              ["Next hearing / important date", row.important_date && day(row.important_date)],
              ["Completed", row.completed_at && day(row.completed_at)],
              ["Closed", row.closed_at && day(row.closed_at)],
            ]}
          />
        </Card>
        <Card
          title="Deadlines"
          flush
          actions={
            canDeadline && (
              <Button variant="secondary" size="small" icon="plus" onClick={() => setDeadline(true)}>
                Add
              </Button>
            )
          }
        >
          {deadlines.length === 0 ? (
            <p className="lm-small lm-muted" style={{ padding: 18 }}>
              No hearings, meetings or deadlines have been scheduled.
            </p>
          ) : (
            <ul className="lm-list">
              {deadlines.map((item) => (
                <li className="lm-list-item" key={item.id}>
                  <input
                    type="checkbox"
                    className="lm-deadline-check"
                    checked={item.done}
                    disabled={busy === item.id}
                    aria-label={(item.done ? "Mark as not done: " : "Mark as done: ") + item.title}
                    onChange={() =>
                      void run(item.id, async () => {
                        await api("/cases/" + row.id + "/deadlines/" + item.id, { done: !item.done });
                        await reload();
                      })
                    }
                  />
                  <span className="lm-list-main">
                    <span className={"lm-list-title" + (item.done ? " lm-done" : "")}>{item.title}</span>
                    <span className="lm-list-meta">
                      {titleCase(item.kind)} · {day(item.due_on)}
                    </span>
                  </span>
                  {!item.done && item.due_on < today && <Badge tone="danger">Overdue</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        {(row.agreements || []).length > 0 && (
          <Card title="Linked agreements" flush>
            <div className="lm-list">
              {row.agreements!.map((item) => (
                <Link className="lm-list-item" key={item.id} href={"/agreements/" + item.id}>
                  <span className="lm-list-main">
                    <span className="lm-list-title">{item.title}</span>
                  </span>
                  <StatusBadge status={item.status} />
                  <Icon name="chevronRight" size={16} />
                </Link>
              ))}
            </div>
          </Card>
        )}
      </div>
      <Dialog open={deadline} onClose={() => setDeadline(false)} title="Add a date" description="Hearings, meetings and deadlines appear in both parties' calendars.">
        <Form
          submit="Add date"
          onCancel={() => setDeadline(false)}
          onSubmit={async (form) => {
            await api("/cases/" + row.id + "/deadlines", {
              title: text(form, "title"),
              kind: text(form, "kind"),
              due_on: text(form, "due_on"),
            });
            toast.success("Date added to the case calendar.");
            setDeadline(false);
            await reload();
          }}
        >
          <Field name="title" label="Title" minLength={3} maxLength={180} placeholder="e.g. First hearing" />
          <div className="lm-form-grid">
            <Field
              name="kind"
              label="Type"
              value="deadline"
              options={[
                ["hearing", "Hearing"],
                ["meeting", "Meeting"],
                ["deadline", "Deadline"],
                ["filing", "Filing"],
                ["other", "Other"],
              ]}
            />
            <Field name="due_on" label="Date" type="date" />
          </div>
        </Form>
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------- documents */
function CaseDocuments({ row, reload }: { row: Case; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const readOnly = READ_ONLY.has(row.status);
  return (
    <>
      <Card
        title="Case documents"
        flush
        actions={
          !readOnly && (
            <Button size="small" icon="upload" onClick={() => setOpen(true)}>
              Upload
            </Button>
          )
        }
      >
        <DocumentList
          documents={row.attachments || []}
          people={row.people}
          emptyText={readOnly ? "No documents were added to this case." : "No documents yet. Upload evidence, filings or correspondence."}
        />
      </Card>
      <p className="lm-tiny lm-subtle" style={{ marginTop: 10 }}>
        Documents are private to the client and the Wakeel of this case.
      </p>
      <UploadDialog open={open} onClose={() => setOpen(false)} path={"/cases/" + row.id + "/attachments"} onDone={() => void reload()} />
    </>
  );
}

/* --------------------------------------------------------------- finance */
function Finance({ row, userId, reload }: { row: Case; userId: string; reload: () => Promise<void> }) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [feeOpen, setFeeOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [declining, setDeclining] = useState<CaseFee | null>(null);
  const [rejecting, setRejecting] = useState<CasePayment | null>(null);
  const people = row.people || {};
  const actions = row.actions || [];
  const wakeel = userId === row.wakeel_id;
  const fees = [...(row.fees || [])].reverse();
  const payments = [...(row.payments || [])].reverse();
  const paid = row.paid || 0;
  const agreed = row.agreed_fee != null ? Number(row.agreed_fee) : null;
  const currency = row.currency || "PKR";
  const feeOpenForDecision = !["DRAFT", "REJECTED", "CANCELLED", "CLOSED", "COMPLETED", "DISMISSED", "RESOLVED"].includes(row.status);
  const details = row.details || {};
  // Terms of the fee currently in force; before any agreement, the original proposal.
  const current = fees.find((fee) => fee.status === "ACCEPTED");
  const terms = current
    ? { advance: current.advance, schedule: current.schedule, expenses: current.expenses, notes: current.note }
    : {
        advance: details.advance_payment,
        schedule: details.payment_schedule,
        expenses: details.expenses,
        notes: details.payment_notes,
      };
  async function decideFee(fee: CaseFee, action: "accept" | "reject", note = "") {
    await api(`/cases/${row.id}/fees/${fee.id}/decision`, { action, note });
    await reload();
  }
  async function decidePayment(payment: CasePayment, action: "confirm" | "reject") {
    await api(`/cases/${row.id}/payments/${payment.id}/decision`, { action });
    await reload();
  }
  return (
    <div className="lm-stack">
      <div className="lm-stats">
        <Stat
          label={agreed != null ? "Agreed fee" : "Proposed fee"}
          icon="money"
          value={agreed != null ? money(agreed, currency) : row.proposed_fee != null ? money(row.proposed_fee, currency) : "—"}
          hint={agreed != null ? feeTypeLabel(row.fee_type) : row.proposed_fee != null ? "Not agreed yet" : "No fee proposed"}
        />
        <Stat label="Paid" icon="checkCircle" value={money(paid, currency)} hint="Confirmed by the Wakeel" />
        <Stat
          label="Outstanding"
          icon="clock"
          value={agreed != null ? money(Math.max(0, agreed - paid), currency) : "—"}
          attention={agreed != null && agreed - paid > 0 && row.status === "COMPLETED"}
        />
        <Stat
          label="Payment status"
          value={agreed != null ? <StatusBadge status={row.payment_status || "UNPAID"} /> : "—"}
        />
      </div>
      {(terms.advance || terms.schedule || terms.expenses || terms.notes) && (
        <Card title={current ? "Agreed payment terms" : "Proposed payment terms"}>
          <KeyValue
            items={[
              ["Advance payment", terms.advance && money(terms.advance, currency)],
              ["Payment schedule", terms.schedule && <span className="lm-prose">{terms.schedule}</span>],
              ["Additional expenses", terms.expenses && <span className="lm-prose">{terms.expenses}</span>],
              ["Payment notes", terms.notes && <span className="lm-prose">{terms.notes}</span>],
            ]}
          />
        </Card>
      )}
      <Card
        title="Fee history"
        flush
        actions={
          actions.includes("propose_fee") && (
            <Button variant="secondary" size="small" icon="plus" onClick={() => setFeeOpen(true)}>
              {agreed != null ? "Propose a fee change" : "Propose fee"}
            </Button>
          )
        }
      >
        {fees.length === 0 ? (
          <EmptyState icon="money" title="No fee has been proposed">
            Either party can propose a fee. It becomes the agreed fee only when the other party accepts.
          </EmptyState>
        ) : (
          <div className="lm-table-wrap">
            <table className="lm-table responsive">
              <thead>
                <tr>
                  <th>Amount</th>
                  <th>Type</th>
                  <th>Advance</th>
                  <th>Proposed by</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {fees.map((fee) => (
                  <tr key={fee.id}>
                    <td data-label="Amount" className="lm-num lm-strong">
                      {money(fee.amount, fee.currency)}
                    </td>
                    <td data-label="Type">{feeTypeLabel(fee.fee_type)}</td>
                    <td data-label="Advance">{fee.advance != null ? money(fee.advance, fee.currency) : "—"}</td>
                    <td data-label="Proposed by">
                      <span className="lm-small">
                        {fee.proposed_by === userId ? "You" : people[fee.proposed_by] || "—"}
                        <span className="lm-subtle"> · {day(fee.created_at)}</span>
                      </span>
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={fee.status} />
                    </td>
                    <td data-label="Notes">
                      <span className="lm-small lm-muted lm-wrap">
                        {[fee.note, fee.schedule && "Schedule: " + fee.schedule, fee.expenses && "Expenses: " + fee.expenses, fee.decision_note && "Decision: " + fee.decision_note]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </span>
                    </td>
                    <td className="num">
                      {fee.status === "PROPOSED" && fee.proposed_by !== userId && feeOpenForDecision ? (
                        <span className="lm-row end nowrap">
                          <Button
                            size="small"
                            busy={busy === "fee" + fee.id}
                            onClick={() => void run("fee" + fee.id, () => decideFee(fee, "accept"), "Fee agreed.")}
                          >
                            Accept
                          </Button>
                          <Button size="small" variant="secondary" onClick={() => setDeclining(fee)}>
                            Decline
                          </Button>
                        </span>
                      ) : fee.status === "PROPOSED" && fee.proposed_by === userId ? (
                        <span className="lm-tiny lm-subtle">Awaiting response</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card
        title="Payments"
        flush
        actions={
          actions.includes("record_payment") && (
            <Button variant="secondary" size="small" icon="plus" onClick={() => setPayOpen(true)}>
              {wakeel ? "Record payment received" : "Report a payment"}
            </Button>
          )
        }
      >
        {payments.length === 0 ? (
          <EmptyState icon="money" title="No payments recorded">
            LegalMind does not process payments. Record payments made outside the platform here.
          </EmptyState>
        ) : (
          <div className="lm-table-wrap">
            <table className="lm-table responsive">
              <thead>
                <tr>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Recorded by</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td data-label="Amount" className="lm-num lm-strong">
                      {money(payment.amount, currency)}
                    </td>
                    <td data-label="Method">{payment.method || "—"}</td>
                    <td data-label="Reference">
                      <span className="lm-wrap">{[payment.reference, payment.note].filter(Boolean).join(" · ") || "—"}</span>
                    </td>
                    <td data-label="Recorded by">
                      <span className="lm-small">
                        {payment.recorded_by === userId ? "You" : people[payment.recorded_by] || "—"}
                        <span className="lm-subtle"> · {day(payment.created_at)}</span>
                      </span>
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="num">
                      {payment.status === "PENDING" && wakeel ? (
                        <span className="lm-row end nowrap">
                          <Button
                            size="small"
                            busy={busy === "pay" + payment.id}
                            onClick={() => void run("pay" + payment.id, () => decidePayment(payment, "confirm"), "Payment confirmed.")}
                          >
                            Confirm
                          </Button>
                          <Button size="small" variant="secondary" onClick={() => setRejecting(payment)}>
                            Not received
                          </Button>
                        </span>
                      ) : payment.status === "PENDING" ? (
                        <span className="lm-tiny lm-subtle">Awaiting Wakeel</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="lm-tiny lm-subtle">
        A payment counts towards the agreed fee only after the Wakeel confirms receiving it.
      </p>

      <Dialog
        open={feeOpen}
        onClose={() => setFeeOpen(false)}
        title={agreed != null ? "Propose a fee change" : "Propose a fee"}
        description="The other party must accept before this becomes the agreed fee. Any earlier open proposal is replaced."
      >
        <Form
          submit="Send proposal"
          onCancel={() => setFeeOpen(false)}
          onSubmit={async (form) => {
            const amount = text(form, "amount");
            const advance = text(form, "advance");
            if (advance && Number(advance) > Number(amount))
              throw new ApiError("The advance payment cannot exceed the fee.", 422, {
                advance: "The advance payment cannot exceed the fee.",
              });
            await api("/cases/" + row.id + "/fees", {
              amount,
              fee_type: text(form, "fee_type"),
              currency: text(form, "currency"),
              advance: advance || null,
              schedule: text(form, "schedule"),
              expenses: text(form, "expenses"),
              note: text(form, "note"),
            });
            toast.success("Fee proposal sent.");
            setFeeOpen(false);
            await reload();
          }}
        >
          <div className="lm-form-grid">
            <Field name="amount" label="Amount" type="number" min={0} value={row.proposed_fee != null ? Number(row.proposed_fee) : ""} />
            <Field name="currency" label="Currency" value={currency} options={["PKR", "USD"]} />
            <Field name="fee_type" label="Fee type" value={row.fee_type || "FIXED"} options={FEE_TYPES.map(([value, label]) => [value, label] as const)} />
            <Field name="advance" label="Advance payment" type="number" min={0} required={false} />
          </div>
          <Field name="schedule" label="Payment schedule" rows={2} required={false} maxLength={2000} />
          <Field name="expenses" label="Additional expenses" rows={2} required={false} maxLength={2000} />
          <Field name="note" label="Note" rows={2} required={false} maxLength={2000} />
        </Form>
      </Dialog>
      <Dialog
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={wakeel ? "Record a payment received" : "Report a payment"}
        description={
          wakeel
            ? "Recording a payment you received confirms it immediately."
            : "Your Wakeel confirms the payment after receiving it. Until then it is shown as pending."
        }
      >
        <Form
          submit={wakeel ? "Record payment" : "Report payment"}
          onCancel={() => setPayOpen(false)}
          onSubmit={async (form) => {
            await api("/cases/" + row.id + "/payments", {
              amount: text(form, "amount"),
              method: text(form, "method"),
              reference: text(form, "reference"),
              note: text(form, "note"),
            });
            toast.success(wakeel ? "Payment recorded." : "Payment reported. Your Wakeel will confirm it.");
            setPayOpen(false);
            await reload();
          }}
        >
          <div className="lm-form-grid">
            <Field name="amount" label={"Amount (" + currency + ")"} type="number" min={0.01} />
            <Field name="method" label="Method" required={false} maxLength={40} options={["Bank transfer", "Cash", "Cheque", "Mobile wallet", "Other"]} />
          </div>
          <Field name="reference" label="Reference" required={false} maxLength={120} hint="Transaction ID, cheque or receipt number." />
          <Field name="note" label="Note" rows={2} required={false} maxLength={2000} />
        </Form>
      </Dialog>
      <ConfirmDialog
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title="Decline this fee proposal?"
        confirmLabel="Decline fee"
        danger
        reason={{ label: "Reason or counter-suggestion" }}
        onConfirm={async (note) => {
          if (declining) await decideFee(declining, "reject", note);
          toast.success("Fee proposal declined.");
        }}
      >
        {declining && `${money(declining.amount, declining.currency)} will be declined. The currently agreed fee, if any, stays in place.`}
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Mark this payment as not received?"
        confirmLabel="Not received"
        danger
        onConfirm={async () => {
          if (rejecting) await decidePayment(rejecting, "reject");
          toast.success("Payment marked as not received.");
        }}
      >
        {rejecting && `${money(rejecting.amount, currency)} reported by your client will not count towards the fee.`}
      </ConfirmDialog>
    </div>
  );
}

/* -------------------------------------------------------------- timeline */
const KIND_ICON: Record<string, IconName> = {
  status: "activity",
  fee: "money",
  payment: "money",
  deadline: "calendar",
  document: "file",
  update: "pen",
};
function History({ row }: { row: Case }) {
  const people = row.people || {};
  const updates = [...(row.updates || [])].reverse();
  const tone = (status: string): Tone | undefined =>
    ["REJECTED", "CANCELLED", "DISMISSED"].includes(status)
      ? "danger"
      : ["ACCEPTED", "COMPLETED", "ACTIVE", "RESOLVED"].includes(status)
        ? "success"
        : "primary";
  const items: TimelineEntry[] = updates.map((update) => {
    const changed = update.kind === "status" || (update.from_status && update.from_status !== update.status);
    return {
      id: update.id,
      icon: KIND_ICON[update.kind || "update"] || "pen",
      tone: changed ? tone(update.status) : undefined,
      title: changed ? (
        <span className="lm-row" style={{ gap: 6 }}>
          {update.from_status && (
            <>
              <StatusBadge status={update.from_status} />
              <Icon name="arrowRight" size={13} className="lm-subtle" />
            </>
          )}
          <StatusBadge status={update.status} />
        </span>
      ) : (
        <span className="lm-prose" style={{ color: "var(--text)" }}>
          {update.note}
        </span>
      ),
      body: changed ? <span className="lm-prose">{update.note}</span> : undefined,
      meta: (people[update.actor_id] || "Participant") + " · " + date(update.created_at),
    };
  });
  return (
    <Card title="Case history">
      {items.length ? (
        <Timeline items={items} />
      ) : (
        <EmptyState icon="activity" title="No activity yet" />
      )}
    </Card>
  );
}
