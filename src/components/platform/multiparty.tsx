"use client";
/**
 * Multi-party agreements (wizard, detail, invitations) and the document,
 * version and history views shared with two-party service agreements.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AGREEMENT_TYPES,
  ApiError,
  api,
  date,
  day,
  errorMessage,
  money,
  relative,
  title as titleCase,
  type Acceptance,
  type Agreement,
  type AgreementEvent,
  type Invitation,
  type Party,
  type Version,
} from "@/lib/platform";
import { useSession } from "./session";
import { Icon } from "./icons";
import {
  Alert,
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
  PageHeader,
  PasswordField,
  StatusBadge,
  Steps,
  Tabs,
  Timeline,
  statusLabel,
  text,
  useAction,
  useData,
  useTab,
  useToast,
  type TimelineEntry,
  type Tone,
} from "./ui";

/* ------------------------------------------------------- shared: clauses */
export type Clause = readonly [key: string, label: string];
type TermValues = Record<string, string | null | undefined>;
export type AnyVersion = Omit<Version, "terms"> & {
  terms: TermValues;
  author_id?: string;
};
export const PARTY_CLAUSES: Clause[] = [
  ["description", "Purpose"],
  ["scope", "Scope"],
  ["obligations", "Obligations of the parties"],
  ["deliverables", "Deliverables"],
  ["fees", "Consideration and fees"],
  ["payment_terms", "Payment terms"],
  ["payment_schedule", "Payment schedule"],
  ["start_date", "Start date"],
  ["effective_date", "Effective date"],
  ["expiry_date", "Expiry date"],
  ["completion_date", "Completion date"],
  ["party_responsibilities", "Responsibilities of the parties"],
  ["wakeel_responsibilities", "Responsibilities of the Wakeel"],
  ["conditions", "Conditions"],
  ["required_documents", "Required documents"],
  ["confidentiality", "Confidentiality"],
  ["termination", "Termination"],
  ["dispute_resolution", "Dispute resolution"],
  ["governing_law", "Governing law and jurisdiction"],
  ["renewal", "Renewal"],
  ["other_terms", "Other terms"],
];
const PARTY_META: Clause[] = [
  ["title", "Title"],
  ["agreement_type", "Agreement type"],
  ["category", "Category"],
  ["currency", "Currency"],
];
/** A term as it should read in the document (dates and money formatted). */
export function termText(key: string, terms: TermValues) {
  const value = terms[key];
  if (value === null || value === undefined || value === "") return "";
  if (key === "fees") return money(value, terms.currency || "PKR");
  if (key.endsWith("_date")) return day(String(value));
  return String(value);
}

/* ------------------------------------------------------ shared: document */
export type SheetParty = { label: string; name: string; detail?: string };
export type SheetSignature = { name: string; role?: string; at: string };
/** Paper-like, print-friendly rendering of one immutable version. */
export function DocumentSheet({
  heading,
  kicker,
  reference,
  parties,
  clauses,
  terms,
  version,
  digest,
  created,
  signatures,
  note,
}: {
  heading: string;
  kicker?: string;
  reference?: string;
  parties: SheetParty[];
  clauses: Clause[];
  terms: TermValues;
  version?: number;
  digest?: string;
  created?: string;
  signatures?: SheetSignature[];
  note?: ReactNode;
}) {
  const filled = clauses.filter(([key]) => termText(key, terms));
  return (
    <article className="lm-ag-sheet">
      <header>
        {kicker && <p className="lm-eyebrow">{kicker}</p>}
        <h2 dir="auto">{heading || "Untitled agreement"}</h2>
        <p className="lm-tiny lm-subtle">
          {[
            reference && "Reference " + reference,
            version && "Version " + version,
            created && day(created),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      {note}
      {parties.length > 0 && (
        <section>
          <h3>Parties</h3>
          <ul className="lm-ag-sheet-parties">
            {parties.map((party, index) => (
              <li key={index}>
                <span className="lm-tiny lm-subtle">{party.label}</span>
                <strong dir="auto">{party.name}</strong>
                {party.detail && (
                  <span className="lm-small lm-muted">{party.detail}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ol className="lm-ag-clauses">
        {filled.map(([key, label]) => (
          <li key={key}>
            <h3>{label}</h3>
            <p dir="auto">{termText(key, terms)}</p>
          </li>
        ))}
      </ol>
      {filled.length === 0 && (
        <p className="lm-muted">No terms have been entered yet.</p>
      )}
      {signatures && signatures.length > 0 && (
        <section>
          <h3>Signed electronically</h3>
          <ul className="lm-ag-sheet-parties">
            {signatures.map((signature, index) => (
              <li key={index}>
                <span className="lm-ag-signed-name" dir="auto">
                  {signature.name}
                </span>
                <span className="lm-tiny lm-subtle">
                  {[signature.role, date(signature.at)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {digest && (
        <footer>
          <span>
            {version ? "Version " + version + " · " : ""}SHA-256 fingerprint
          </span>
          <code>{digest}</code>
        </footer>
      )}
    </article>
  );
}

/* ------------------------------------------------------ shared: versions */
export function VersionsPanel({
  versions,
  clauses,
  meta = [],
  current,
  active,
  signed,
  people,
  renderSheet,
}: {
  versions: AnyVersion[];
  clauses: Clause[];
  /** Non-clause fields that should also appear in comparisons. */
  meta?: Clause[];
  current: number;
  active: number | null;
  /** Version numbers carrying at least one signature. */
  signed: Set<number>;
  people?: Record<string, string>;
  renderSheet: (version: AnyVersion) => ReactNode;
}) {
  const ordered = useMemo(
    () => [...versions].sort((a, b) => b.number - a.number),
    [versions],
  );
  const [view, setView] = useState<number | null>(null);
  const [to, setTo] = useState(current);
  const [from, setFrom] = useState(
    ordered.find((v) => v.number < current)?.number ?? current,
  );
  const older = versions.find((v) => v.number === from);
  const newer = versions.find((v) => v.number === to);
  const viewing = versions.find((v) => v.number === view);
  const changes =
    older && newer && older.number !== newer.number
      ? [...meta, ...clauses].filter(
          ([key]) => termText(key, older.terms) !== termText(key, newer.terms),
        )
      : [];
  return (
    <div className="lm-stack">
      <Card title="Version history" flush>
        <div className="lm-table-wrap">
          <table className="lm-table responsive">
            <thead>
              <tr>
                <th>Version</th>
                <th>Author</th>
                <th>Created</th>
                <th>Fingerprint</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((version) => (
                <tr key={version.number}>
                  <td data-label="Version">
                    <span className="lm-row" style={{ gap: 6 }}>
                      <span className="lm-strong">
                        Version {version.number}
                      </span>
                      {version.number === current && (
                        <Badge tone="primary" plain>
                          Current
                        </Badge>
                      )}
                      {version.number === active && (
                        <Badge tone="success" plain>
                          In effect
                        </Badge>
                      )}
                      {signed.has(version.number) && (
                        <Badge tone="info" plain>
                          Signed · locked
                        </Badge>
                      )}
                    </span>
                  </td>
                  <td data-label="Author">
                    {(version.author_id && people?.[version.author_id]) || "—"}
                  </td>
                  <td data-label="Created">{date(version.created_at)}</td>
                  <td data-label="Fingerprint">
                    <code className="lm-mono" title={version.digest}>
                      {version.digest.slice(0, 12)}…
                    </code>
                  </td>
                  <td className="num">
                    <Button
                      variant="secondary"
                      size="small"
                      icon="eye"
                      onClick={() => setView(version.number)}
                    >
                      View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Compare versions">
        {versions.length < 2 ? (
          <p className="lm-muted">
            There is only one version. Revisions will appear here with their
            changes; earlier versions are never overwritten.
          </p>
        ) : (
          <div className="lm-stack">
            <div className="lm-row">
              <label className="lm-field" style={{ flex: "1 1 140px" }}>
                <span>From</span>
                <select
                  value={from}
                  onChange={(e) => setFrom(Number(e.target.value))}
                >
                  {ordered.map((v) => (
                    <option key={v.number} value={v.number}>
                      Version {v.number}
                    </option>
                  ))}
                </select>
              </label>
              <label className="lm-field" style={{ flex: "1 1 140px" }}>
                <span>To</span>
                <select
                  value={to}
                  onChange={(e) => setTo(Number(e.target.value))}
                >
                  {ordered.map((v) => (
                    <option key={v.number} value={v.number}>
                      Version {v.number}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {from === to ? (
              <p className="lm-muted">Choose two different versions.</p>
            ) : changes.length === 0 ? (
              <p className="lm-muted">These versions have identical terms.</p>
            ) : (
              <div className="lm-ag-diff">
                {changes.map(([key, label]) => (
                  <div key={key}>
                    <h4>{label}</h4>
                    <p dir="auto">
                      <del>{termText(key, older!.terms) || "Not specified"}</del>
                    </p>
                    <p dir="auto">
                      <ins>{termText(key, newer!.terms) || "Not specified"}</ins>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>
      <Dialog
        open={Boolean(viewing)}
        onClose={() => setView(null)}
        title={"Version " + (viewing?.number ?? "")}
        description="Versions are immutable records. This view is read-only."
        wide
      >
        {viewing && renderSheet(viewing)}
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------- shared: history */
const EVENT_WORDS: Record<string, string> = {
  create: "created the draft",
  send: "sent the agreement for review",
  review: "started reviewing",
  accept: "accepted the terms",
  approve: "approved this version",
  decline: "declined the agreement",
  reject: "rejected the agreement",
  request_changes: "requested changes",
  reject_changes: "declined the requested changes",
  revise: "revised the terms",
  amend: "proposed an amendment",
  open_signing: "opened the agreement for signatures",
  sign: "signed",
  withdraw: "withdrew the agreement",
  request_closure: "confirmed completion",
  confirm_closure: "confirmed completion",
  request_termination: "requested termination",
  confirm_termination: "confirmed termination",
  archive: "archived the agreement",
  dispute: "raised a dispute",
  dispute_resolved: "resolved the dispute",
  resend_invitations: "re-sent the invitations",
  invitation_accept: "accepted the invitation",
  invitation_decline: "declined the invitation",
  expire: "The agreement expired",
  activate: "The agreement came into effect",
};
function eventTone(action: string): Tone {
  if (["sign", "approve", "accept", "activate", "confirm_closure"].includes(action))
    return "success";
  if (
    ["decline", "reject", "withdraw", "dispute", "expire", "invitation_decline"].includes(
      action,
    )
  )
    return "danger";
  return "primary";
}
export function HistoryTimeline({
  events,
  people,
}: {
  events: AgreementEvent[];
  people?: Record<string, string>;
}) {
  if (!events.length)
    return <EmptyState icon="activity" title="No activity has been recorded yet." />;
  const items: TimelineEntry[] = [...events].reverse().map((event) => {
    const system = event.action === "expire" || event.action === "activate";
    const words = EVENT_WORDS[event.action] || titleCase(event.action);
    return {
      id: event.id,
      tone: eventTone(event.action),
      icon:
        event.action === "sign"
          ? "signature"
          : eventTone(event.action) === "danger"
            ? "x"
            : "check",
      title: system ? (
        words
      ) : (
        <>
          <span className="lm-strong">
            {people?.[event.actor_id] || "A participant"}
          </span>{" "}
          {words}
        </>
      ),
      body: event.reason ? <span dir="auto">“{event.reason}”</span> : undefined,
      meta: [
        event.from_status !== event.to_status &&
          statusLabel(event.from_status) + " → " + statusLabel(event.to_status),
        "Version " + event.version,
        date(event.created_at),
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });
  return <Timeline items={items} />;
}

/** Signature, completion and termination records exactly as stored. */
export function AcceptanceRecords({
  acceptances,
  roles,
}: {
  acceptances: Acceptance[];
  /** account id -> party role, when known. */
  roles?: Record<string, string>;
}) {
  if (!acceptances.length)
    return (
      <EmptyState icon="signature" title="No signatures or confirmations yet.">
        Records appear here as each party signs or confirms.
      </EmptyState>
    );
  return (
    <div className="lm-table-wrap">
      <table className="lm-table responsive">
        <thead>
          <tr>
            <th>Name</th>
            <th>Record</th>
            <th>Version</th>
            <th>When</th>
            <th>Fingerprint</th>
            <th>Method</th>
          </tr>
        </thead>
        <tbody>
          {acceptances.map((record) => (
            <tr key={record.id}>
              <td data-label="Name">
                <span className="lm-strong" dir="auto">
                  {record.signed_name}
                </span>
                {roles?.[record.user_id] && (
                  <span className="lm-tiny lm-subtle">
                    {" · "}
                    {roles[record.user_id]}
                  </span>
                )}
              </td>
              <td data-label="Record">
                <Badge
                  tone={record.kind === "signature" ? "success" : "info"}
                  plain
                >
                  {record.kind === "signature"
                    ? "Signature"
                    : record.kind === "completion"
                      ? "Completion confirmed"
                      : record.kind === "termination"
                        ? "Termination confirmed"
                        : titleCase(record.kind)}
                </Badge>
              </td>
              <td data-label="Version">Version {record.version}</td>
              <td data-label="When">{date(record.created_at)}</td>
              <td data-label="Fingerprint">
                {record.digest ? (
                  <code className="lm-mono" title={record.digest}>
                    {record.digest.slice(0, 12)}…
                  </code>
                ) : (
                  "—"
                )}
              </td>
              <td data-label="Method">
                {record.evidence?.method
                  ? titleCase(record.evidence.method)
                  : record.kind === "signature"
                    ? "Typed name and consent"
                    : "Account confirmation"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* --------------------------------------------------- multi-party: editor */
type Values = Record<string, string>;
type Errors = Record<string, string>;
const BASIC_FIELDS = ["title", "agreement_type", "category", "description"];
const NULLABLE = ["fees", "start_date", "expiry_date", "completion_date"];
const TERM_KEYS = [...PARTY_META, ...PARTY_CLAUSES].map(([key]) => key);

function typeProfile(type: string) {
  return {
    rental: type.startsWith("Rental"),
    nda: type.startsWith("Non-disclosure"),
    money: type.startsWith("Loan") || type.startsWith("Sale"),
    work: type.startsWith("Employment") || type.startsWith("Legal service"),
    legal: type.startsWith("Legal service"),
  };
}
function validateBasics(values: Values) {
  const errors: Errors = {};
  if (!values.agreement_type) errors.agreement_type = "Choose an agreement type.";
  if ((values.title || "").trim().length < 3)
    errors.title = "Enter a title of at least 3 characters.";
  if ((values.description || "").trim().length < 10)
    errors.description = "Describe the purpose in at least 10 characters.";
  return errors;
}
function validateTerms(values: Values) {
  const errors: Errors = {};
  const profile = typeProfile(values.agreement_type || "");
  const need = (key: string, minimum: number, message: string) => {
    if ((values[key] || "").trim().length < minimum) errors[key] = message;
  };
  need("scope", 5, "Describe the scope in at least 5 characters.");
  need("obligations", 3, "State what each party must do.");
  need("termination", 3, "State how the agreement can be ended.");
  need("dispute_resolution", 3, "State how disputes will be resolved.");
  need("governing_law", 3, "State the governing law and jurisdiction.");
  if (!values.effective_date) errors.effective_date = "Choose the effective date.";
  if (profile.nda)
    need("confidentiality", 3, "A non-disclosure agreement needs a confidentiality clause.");
  if (values.fees && !(Number(values.fees) >= 0)) errors.fees = "Enter a valid amount.";
  else if (profile.money && !values.fees)
    errors.fees = "Enter the amount for this type of agreement.";
  for (const key of ["expiry_date", "completion_date"])
    if (values[key] && values.effective_date && values[key] < values.effective_date)
      errors[key] = "This date must be on or after the effective date.";
  return errors;
}
function toPayload(values: Values) {
  const terms: Record<string, string | null> = {};
  for (const key of TERM_KEYS) {
    const value = (values[key] || "").trim();
    terms[key] = NULLABLE.includes(key) ? value || null : value;
  }
  terms.currency = values.currency || "PKR";
  return terms;
}
function fromTerms(terms: TermValues): Values {
  const values: Values = {};
  for (const key of TERM_KEYS) values[key] = terms[key] == null ? "" : String(terms[key]);
  values.currency ||= "PKR";
  return values;
}

function Input({
  name,
  label,
  values,
  errors,
  set,
  type = "text",
  rows,
  required,
  hint,
  placeholder,
  options,
  full,
  maxLength,
}: {
  name: string;
  label: string;
  values: Values;
  errors: Errors;
  set: (name: string, value: string) => void;
  type?: string;
  rows?: number;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  options?: readonly string[];
  full?: boolean;
  maxLength?: number;
}) {
  const shared = {
    name,
    value: values[name] || "",
    "aria-invalid": Boolean(errors[name]) || undefined,
    placeholder,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => set(name, event.target.value),
  };
  return (
    <label className={"lm-field" + (full ? " full" : "")}>
      <span>
        {label}
        {!required && <span className="lm-optional">(optional)</span>}
      </span>
      {options ? (
        <select {...shared}>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : rows ? (
        <textarea {...shared} rows={rows} maxLength={maxLength || 5000} />
      ) : (
        <input
          {...shared}
          type={type}
          maxLength={maxLength || 255}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "any" : undefined}
          inputMode={type === "number" ? "decimal" : undefined}
        />
      )}
      {errors[name] ? (
        <span className="lm-error" role="alert">
          {errors[name]}
        </span>
      ) : hint ? (
        <span className="lm-hint">{hint}</span>
      ) : null}
    </label>
  );
}
type EditorProps = {
  values: Values;
  errors: Errors;
  set: (name: string, value: string) => void;
};
function BasicsEditor({ values, errors, set }: EditorProps) {
  const profile = typeProfile(values.agreement_type || "");
  return (
    <div className="lm-stack">
      <div className="lm-field">
        <span id="agreement-type-label">Agreement type</span>
        <div
          className="lm-choice-grid"
          role="radiogroup"
          aria-labelledby="agreement-type-label"
        >
          {AGREEMENT_TYPES.map((type) => (
            <label className="lm-choice" key={type}>
              <input
                type="radio"
                name="agreement_type"
                checked={values.agreement_type === type}
                onChange={() => set("agreement_type", type)}
              />
              {type}
            </label>
          ))}
        </div>
        {errors.agreement_type && (
          <span className="lm-error" role="alert">
            {errors.agreement_type}
          </span>
        )}
      </div>
      {values.agreement_type && (
        <Alert tone="info">
          {profile.rental
            ? "Tenancy: describe the property under Scope and the rent, deposit and due dates under Payment terms."
            : profile.nda
              ? "Non-disclosure: the Confidentiality clause is required and should define what is confidential and for how long."
              : profile.money
                ? "This type needs the amount under Fees, with payment terms and any schedule of instalments."
                : profile.work
                  ? "Describe the deliverables and each side’s responsibilities so the work can be measured."
                  : "Fill in the clauses that apply; empty optional clauses are left out of the document."}
        </Alert>
      )}
      <div className="lm-form-grid">
        <Input
          name="title"
          label="Agreement title"
          required
          maxLength={180}
          placeholder="e.g. Shop partnership agreement"
          {...{ values, errors, set }}
        />
        <Input
          name="category"
          label="Category"
          maxLength={80}
          placeholder="e.g. Commercial, Family, Property"
          {...{ values, errors, set }}
        />
        <Input
          name="description"
          label="Description and purpose"
          rows={3}
          required
          full
          placeholder="What this agreement is for and the background the parties rely on."
          {...{ values, errors, set }}
        />
      </div>
    </div>
  );
}
function TermsEditor({
  values,
  errors,
  set,
  wakeel,
}: EditorProps & { wakeel: boolean }) {
  const profile = typeProfile(values.agreement_type || "");
  const props = { values, errors, set };
  return (
    <div className="lm-stack loose">
      <section className="lm-ag-group">
        <h3>Scope and obligations</h3>
        <div className="lm-form-grid">
          <Input
            name="scope"
            label="Scope"
            rows={3}
            required
            full
            placeholder={
              profile.rental
                ? "Property address, description, permitted use and what is included."
                : "What the agreement covers."
            }
            {...props}
          />
          <Input
            name="obligations"
            label="Obligations of the parties"
            rows={3}
            required
            full
            placeholder="What each party agrees to do."
            {...props}
          />
          <Input
            name="deliverables"
            label="Deliverables"
            rows={3}
            full
            hint={profile.work ? "Recommended for this agreement type." : undefined}
            {...props}
          />
        </div>
      </section>
      <section className="lm-ag-group">
        <h3>Fees and payment</h3>
        <div className="lm-form-grid">
          <Input
            name="fees"
            label={profile.rental ? "Rent or total amount" : "Fees or consideration"}
            type="number"
            required={profile.money}
            {...props}
          />
          <Input
            name="currency"
            label="Currency"
            options={["PKR", "USD"]}
            required
            {...props}
          />
          <Input
            name="payment_terms"
            label="Payment terms"
            rows={3}
            full
            placeholder={
              profile.rental
                ? "Monthly rent, due date, security deposit, annual increase."
                : "How and when payment is made."
            }
            {...props}
          />
          <Input
            name="payment_schedule"
            label="Payment schedule"
            rows={2}
            full
            placeholder="Instalments or milestones, if any."
            {...props}
          />
        </div>
      </section>
      <section className="lm-ag-group">
        <h3>Dates</h3>
        <div className="lm-form-grid">
          <Input name="effective_date" label="Effective date" type="date" required {...props} />
          <Input name="start_date" label="Start date" type="date" {...props} />
          <Input
            name="expiry_date"
            label="Expiry date"
            type="date"
            hint="The agreement expires automatically after this date."
            {...props}
          />
          <Input name="completion_date" label="Completion date" type="date" {...props} />
        </div>
      </section>
      <section className="lm-ag-group">
        <h3>Responsibilities and conditions</h3>
        <div className="lm-form-grid">
          <Input
            name="party_responsibilities"
            label="Responsibilities of the parties"
            rows={3}
            full
            {...props}
          />
          {(profile.legal || wakeel || values.wakeel_responsibilities) && (
            <Input
              name="wakeel_responsibilities"
              label="Responsibilities of the Wakeel"
              rows={3}
              full
              hint="Only if a Wakeel has duties under this agreement."
              {...props}
            />
          )}
          <Input name="conditions" label="Conditions" rows={3} full {...props} />
          <Input
            name="required_documents"
            label="Required documents"
            rows={2}
            full
            {...props}
          />
        </div>
      </section>
      <section className="lm-ag-group">
        <h3>Confidentiality, termination and disputes</h3>
        <div className="lm-form-grid">
          <Input
            name="confidentiality"
            label="Confidentiality"
            rows={3}
            full
            required={profile.nda}
            {...props}
          />
          <Input
            name="termination"
            label="Termination conditions"
            rows={3}
            required
            full
            placeholder="Notice period and grounds for ending the agreement."
            {...props}
          />
          <Input
            name="dispute_resolution"
            label="Dispute resolution"
            rows={3}
            required
            full
            placeholder="e.g. negotiation, then arbitration in Lahore."
            {...props}
          />
          <Input
            name="governing_law"
            label="Governing law and jurisdiction"
            required
            maxLength={500}
            placeholder="e.g. Laws of Pakistan; courts at Lahore"
            {...props}
          />
          <Input name="renewal" label="Renewal conditions" rows={2} full {...props} />
        </div>
      </section>
      <section className="lm-ag-group">
        <h3>Other terms</h3>
        <Input name="other_terms" label="Other terms" rows={3} full {...props} />
      </section>
    </div>
  );
}

/* --------------------------------------------------- multi-party: wizard */
type PartyDraft = {
  key: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  organization: string;
  identification: string;
  address: string;
  signatory: boolean;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WIZARD_STEPS = ["Type and basics", "Parties", "Terms", "Review"];
let partyKey = 1;
const blankParty = (): PartyDraft => ({
  key: partyKey++,
  name: "",
  email: "",
  phone: "",
  role: "",
  organization: "",
  identification: "",
  address: "",
  signatory: true,
});
function validateParties(parties: PartyDraft[]) {
  const errors: Errors = {};
  const seen = new Set<string>();
  parties.forEach((party, index) => {
    const email = party.email.trim().toLowerCase();
    if (party.name.trim().length < 2) errors[index + ".name"] = "Enter the party’s full name.";
    if (!EMAIL.test(email)) errors[index + ".email"] = "Please enter a valid email address.";
    else if (seen.has(email)) errors[index + ".email"] = "Each party needs a different email address.";
    seen.add(email);
    if (party.role.trim().length < 2)
      errors[index + ".role"] = "Enter this party’s role, e.g. Landlord.";
  });
  if (parties.length < 2) errors.form = "Add at least two parties.";
  else if (parties.filter((p) => p.signatory).length < 2)
    errors.form = "An agreement needs at least two signing parties.";
  return errors;
}

export function MultiPartyWizard({ relationshipId }: { relationshipId?: string }) {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const { busy, run } = useAction();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({ currency: "PKR" });
  const [parties, setParties] = useState<PartyDraft[]>(() => [blankParty(), blankParty()]);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const set = (name: string, value: string) => {
    setDirty(true);
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };
  const setParty = (index: number, patch: Partial<PartyDraft>) => {
    setDirty(true);
    setParties((all) => all.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };
  const self = parties.some(
    (p) => p.email.trim().toLowerCase() === user?.email.toLowerCase(),
  );
  function check(target: number) {
    const found =
      target === 0
        ? validateBasics(values)
        : target === 1
          ? validateParties(parties)
          : target === 2
            ? validateTerms(values)
            : {};
    setErrors(found);
    setFormError(
      found.form || (Object.keys(found).length ? "Please check the highlighted fields." : ""),
    );
    return Object.keys(found).length === 0;
  }
  function next() {
    if (!check(step)) return;
    setStep(step + 1);
    window.scrollTo({ top: 0 });
  }
  async function create() {
    for (const target of [0, 1, 2])
      if (!check(target)) {
        setStep(target);
        return;
      }
    await run("create", async () => {
      try {
        const item = await api<Agreement>("/agreements/multi-party", {
          terms: toPayload(values),
          parties: parties.map((party) => ({
            name: party.name.trim(),
            email: party.email.trim().toLowerCase(),
            phone: party.phone.trim(),
            role: party.role.trim(),
            organization: party.organization.trim(),
            identification: party.identification.trim(),
            address: party.address.trim(),
            signatory: party.signatory,
          })),
          relationship_id: relationshipId || null,
        });
        setDirty(false);
        toast.success("Draft created. Review it, then send it to the parties.");
        router.push("/agreements/" + item.id);
      } catch (error) {
        // Put server-side field errors back on the step that owns the field.
        if (error instanceof ApiError && Object.keys(error.fields).length) {
          const field = Object.keys(error.fields)[0];
          const target = BASIC_FIELDS.includes(field)
            ? 0
            : TERM_KEYS.includes(field)
              ? 2
              : 1;
          setStep(target);
          setErrors(target === 1 ? {} : error.fields);
          setFormError(
            target === 1
              ? "A party’s " + field + ": " + error.fields[field]
              : error.message,
          );
        } else setFormError(errorMessage(error));
      }
    });
  }
  const sheetParties: SheetParty[] = parties.map((party) => ({
    label: party.role || "Party",
    name: party.name || "Unnamed party",
    detail: [party.organization, party.email, party.signatory ? "" : "Not signing"]
      .filter(Boolean)
      .join(" · "),
  }));
  return (
    <>
      <PageHeader
        title="New multi-party agreement"
        subtitle="Draft the terms, name the parties and invite them by email. Nothing is shared until you send the draft."
        breadcrumbs={[
          { label: "Agreements", href: "/agreements" },
          { label: "New multi-party agreement" },
        ]}
      />
      <Steps steps={WIZARD_STEPS} current={step} />
      <Card>
        <div className="lm-stack loose lm-tab-panel" key={step}>
          {step === 0 && <BasicsEditor values={values} errors={errors} set={set} />}
          {step === 1 && (
            <div className="lm-stack">
              <Alert tone={self ? "success" : "info"}>
                {self
                  ? "You are listed as a party. You will approve and sign like everyone else."
                  : "You are the drafter only. You can edit and send the agreement but you will not approve or sign it. Add yourself if you are one of the parties."}
              </Alert>
              {parties.map((party, index) => {
                const pv: Values = {
                  name: party.name,
                  email: party.email,
                  role: party.role,
                  phone: party.phone,
                  organization: party.organization,
                  identification: party.identification,
                  address: party.address,
                };
                const pe: Errors = {};
                for (const key of Object.keys(pv))
                  if (errors[index + "." + key]) pe[key] = errors[index + "." + key];
                const change = (name: string, value: string) => {
                  setParty(index, { [name]: value } as Partial<PartyDraft>);
                  setErrors((current) => {
                    const nextErrors = { ...current };
                    delete nextErrors[index + "." + name];
                    return nextErrors;
                  });
                };
                const fields = { values: pv, errors: pe, set: change };
                return (
                  <section className="lm-ag-party" key={party.key}>
                    <div className="lm-row between">
                      <h3>
                        Party {index + 1}
                        {party.email.trim().toLowerCase() === user?.email.toLowerCase() &&
                          " (you)"}
                      </h3>
                      <Button
                        variant="ghost"
                        size="small"
                        icon="trash"
                        disabled={parties.length <= 2}
                        onClick={() => {
                          setParties((all) => all.filter((_, i) => i !== index));
                          setErrors({});
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                    <div className="lm-form-grid">
                      <Input name="name" label="Full name" required maxLength={120} {...fields} />
                      <Input
                        name="email"
                        label="Email address"
                        type="email"
                        required
                        hint="The invitation is sent here. The party must use this address."
                        {...fields}
                      />
                      <Input
                        name="role"
                        label="Role in the agreement"
                        required
                        maxLength={60}
                        placeholder="e.g. Landlord, First partner, Lender"
                        {...fields}
                      />
                      <Input name="phone" label="Phone" maxLength={40} {...fields} />
                      <Input name="organization" label="Organization" maxLength={160} {...fields} />
                      <Input
                        name="identification"
                        label="Identification"
                        maxLength={120}
                        hint="e.g. CNIC or registration number, if the agreement needs it."
                        {...fields}
                      />
                      <Input name="address" label="Address" rows={2} full maxLength={1000} {...fields} />
                    </div>
                    <label className="lm-check">
                      <input
                        type="checkbox"
                        checked={party.signatory}
                        onChange={(event) => setParty(index, { signatory: event.target.checked })}
                      />
                      <span>
                        This party signs the agreement
                        <span className="lm-hint" style={{ display: "block" }}>
                          Untick for someone who should see the agreement but not sign it,
                          such as a witness or adviser.
                        </span>
                      </span>
                    </label>
                  </section>
                );
              })}
              <div className="lm-row">
                <Button
                  variant="secondary"
                  icon="plus"
                  disabled={parties.length >= 12}
                  onClick={() => {
                    setDirty(true);
                    setParties((all) => [...all, blankParty()]);
                  }}
                >
                  Add party
                </Button>
                {!self && user && (
                  <Button
                    variant="secondary"
                    icon="user"
                    disabled={parties.length >= 12}
                    onClick={() => {
                      setDirty(true);
                      setParties((all) => {
                        const mine = { ...blankParty(), name: user.name, email: user.email };
                        const empty = all.findIndex((p) => !p.name && !p.email && !p.role);
                        return empty >= 0
                          ? all.map((p, i) => (i === empty ? { ...mine, key: p.key } : p))
                          : [...all, mine];
                      });
                    }}
                  >
                    Add myself as a party
                  </Button>
                )}
              </div>
            </div>
          )}
          {step === 2 && (
            <TermsEditor
              values={values}
              errors={errors}
              set={set}
              wakeel={user?.role === "wakeel"}
            />
          )}
          {step === 3 && (
            <div className="lm-stack">
              <Alert tone="info" title="Check the draft before you create it">
                You can still revise the draft afterwards. Parties receive their
                invitation only when you send it for review.
              </Alert>
              <DocumentSheet
                heading={values.title}
                kicker={values.agreement_type}
                parties={sheetParties}
                clauses={PARTY_CLAUSES}
                terms={toPayload(values)}
              />
            </div>
          )}
          {formError && <Alert tone="danger">{formError}</Alert>}
          <div className="lm-form-actions">
            {step === 0 ? (
              <Button variant="secondary" href="/agreements">
                Cancel
              </Button>
            ) : (
              <Button
                variant="secondary"
                icon="arrowLeft"
                onClick={() => {
                  setErrors({});
                  setFormError("");
                  setStep(step - 1);
                }}
              >
                Back
              </Button>
            )}
            {step < 3 ? (
              <Button iconRight="arrowRight" onClick={next}>
                Continue
              </Button>
            ) : (
              <Button busy={busy === "create"} onClick={() => void create()}>
                Create draft
              </Button>
            )}
          </div>
        </div>
      </Card>
    </>
  );
}

/* --------------------------------------------------- multi-party: detail */
export const SIGNING_NOTICE =
  "This records your electronic consent with your account identity, the time and a fingerprint of this exact version. It is not an advanced electronic signature issued by an accredited certification service provider under Pakistan's Electronic Transactions Ordinance, 2002. Some documents — including powers of attorney, wills, trusts, negotiable instruments and transfers of immovable property — cannot be executed electronically under that law. Ask your Wakeel whether this agreement also needs to be executed on stamp paper, attested or registered.";
const FLOW = [
  "DRAFT",
  "SENT",
  "UNDER_REVIEW",
  "APPROVED",
  "SIGNING_PENDING",
  "PARTIALLY_SIGNED",
  "FULLY_SIGNED",
  "ACTIVE",
  "COMPLETED",
];
function explain(item: Agreement, mine: Party | undefined, creator: boolean) {
  const pending = (item.parties || []).filter((p) => p.invite_status === "PENDING").length;
  switch (item.status) {
    case "DRAFT":
      return "This draft is private to you. Send it for review to email each party an invitation.";
    case "SENT":
    case "UNDER_REVIEW":
      return (
        (pending ? pending + " invitation(s) are still unanswered. " : "") +
        (mine?.signatory &&
        !(mine.approval === "APPROVED" && mine.approval_version === item.current_version)
          ? "Review the document, then approve it or request changes."
          : "Waiting for every signing party to accept their invitation and approve this version.")
      );
    case "REVISION_REQUESTED":
      return creator
        ? "A party requested changes. Revise the terms to create a new version; approvals start again."
        : "Changes were requested. The author will publish a revised version for approval.";
    case "APPROVED":
      return creator
        ? "Every signing party approved this version. Open it for signatures."
        : "Every signing party approved this version. The author will open it for signatures.";
    case "SIGNING_PENDING":
    case "PARTIALLY_SIGNED":
      return mine?.signatory && mine.signed_version !== item.current_version
        ? "Your signature is needed on version " + item.current_version + "."
        : "Waiting for the remaining parties to sign.";
    case "FULLY_SIGNED":
      return "All parties have signed. The agreement takes effect on its effective date.";
    case "ACTIVE":
      return (
        "This agreement is in effect" +
        (item.expires_on ? " until " + day(item.expires_on) : "") +
        ". Completion or termination needs every signing party to confirm."
      );
    case "CLOSURE_REQUESTED":
      return "Completion was confirmed by some parties. It completes when every signing party confirms.";
    case "TERMINATION_PENDING":
      return "Termination was requested. It takes effect when every signing party confirms.";
    case "DECLINED":
      return "A party rejected this agreement. It is closed and kept as a record.";
    case "WITHDRAWN":
      return "The author withdrew this agreement before it was fully signed.";
    case "COMPLETED":
      return "Every party confirmed completion. The record is preserved.";
    case "TERMINATED":
      return "Every party confirmed termination. The record is preserved.";
    case "EXPIRED":
      return "The agreement passed its expiry date.";
    default:
      return "";
  }
}
type Mode = { title: string; text: ReactNode; confirm: string; danger?: boolean; reason?: "required" | "optional" };
const MODES: Record<string, Mode> = {
  send: {
    title: "Send for review?",
    text: "Each party is emailed an invitation. They see the agreement only after accepting it with the invited email address.",
    confirm: "Send for review",
  },
  resend_invitations: {
    title: "Resend invitations?",
    text: "Parties who have not responded are emailed a new invitation. Earlier links stop working.",
    confirm: "Resend invitations",
  },
  approve: {
    title: "Approve this version?",
    text: "You confirm that you agree with the terms of the current version. Signing is a separate step.",
    confirm: "Approve version",
    reason: "optional",
  },
  request_changes: {
    title: "Request changes",
    text: "Explain what should change. The author will publish a new version and approvals start again.",
    confirm: "Request changes",
    reason: "required",
  },
  reject: {
    title: "Reject this agreement?",
    text: "Rejecting closes the agreement for every party. If the terms only need adjusting, request changes instead.",
    confirm: "Reject agreement",
    danger: true,
    reason: "required",
  },
  open_signing: {
    title: "Open for signatures?",
    text: "Each signing party will be asked to sign the approved version. The text can no longer change without a new version and new approvals.",
    confirm: "Open for signatures",
  },
  withdraw: {
    title: "Withdraw this agreement?",
    text: "The agreement is closed for every party and kept as a record. This cannot be undone.",
    confirm: "Withdraw agreement",
    danger: true,
    reason: "required",
  },
  request_closure: {
    title: "Confirm completion?",
    text: "You confirm that the agreement has been fully performed. It completes when every signing party confirms.",
    confirm: "Confirm completion",
  },
  confirm_closure: {
    title: "Confirm completion?",
    text: "You confirm that the agreement has been fully performed. It completes when every signing party confirms.",
    confirm: "Confirm completion",
  },
  request_termination: {
    title: "Request termination",
    text: "Termination takes effect only when every signing party confirms it.",
    confirm: "Request termination",
    danger: true,
    reason: "required",
  },
  confirm_termination: {
    title: "Confirm termination?",
    text: "You agree to end this agreement. It terminates when every signing party confirms.",
    confirm: "Confirm termination",
    danger: true,
  },
};
const ACTION_LABELS: Record<string, string> = {
  send: "Send for review",
  review: "Start review",
  approve: "Approve",
  request_changes: "Request changes",
  reject: "Reject",
  revise: "Revise terms",
  open_signing: "Open for signatures",
  sign: "Sign agreement",
  withdraw: "Withdraw",
  resend_invitations: "Resend invitations",
  request_closure: "Confirm completion",
  confirm_closure: "Confirm completion",
  request_termination: "Request termination",
  confirm_termination: "Confirm termination",
};
const PRIMARY = ["send", "sign", "approve", "open_signing", "review", "confirm_closure", "confirm_termination"];
const DETAIL_TABS = ["document", "parties", "versions", "signatures", "history"];

export function MultiPartyDetail({
  agreement: item,
  reload,
}: {
  agreement: Agreement;
  reload: () => Promise<void>;
}) {
  const { user } = useSession();
  const toast = useToast();
  const { busy, run } = useAction();
  const [tab, setTab] = useTab(DETAIL_TABS);
  const [mode, setMode] = useState("");
  const parties = item.parties || [];
  const versions = (item.versions || []) as unknown as AnyVersion[];
  const acceptances = item.acceptances || [];
  const current = versions.find((v) => v.number === item.current_version);
  const mine = parties.find((p) => p.id === item.my_party_id);
  const creator = item.creator_id === user?.id;
  const actions = item.actions || [];
  const signedVersions = new Set(
    acceptances.filter((a) => a.kind === "signature").map((a) => a.version),
  );
  const roles = Object.fromEntries(
    parties.filter((p) => p.account_id).map((p) => [p.account_id as string, p.role]),
  );
  async function act(name: string, extra: Record<string, unknown> = {}) {
    try {
      await api("/agreements/" + item.id + "/actions", {
        action: name,
        revision: item.revision,
        ...extra,
      });
    } catch (error) {
      // Someone else acted first: show the latest state before the person retries.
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
      kicker={String(version.terms.agreement_type || item.category || "Agreement")}
      reference={item.reference}
      version={version.number}
      digest={version.digest}
      created={version.created_at}
      clauses={PARTY_CLAUSES}
      terms={version.terms}
      parties={parties.map((p) => ({
        label: p.role,
        name: p.name,
        detail: [p.organization, p.identification, p.address, p.signatory ? "" : "Not signing"]
          .filter(Boolean)
          .join(" · "),
      }))}
      signatures={acceptances
        .filter((a) => a.kind === "signature" && a.version === version.number)
        .map((a) => ({ name: a.signed_name, role: roles[a.user_id], at: a.created_at }))}
    />
  );
  const flowIndex = FLOW.indexOf(item.status === "REVISION_REQUESTED" ? "UNDER_REVIEW" : item.status);
  const approved = parties.filter(
    (p) => p.signatory && p.approval === "APPROVED" && p.approval_version === item.current_version,
  ).length;
  const signed = parties.filter(
    (p) => p.signatory && p.signed_version === item.current_version,
  ).length;
  const signers = parties.filter((p) => p.signatory).length;
  const confirm = MODES[mode];
  return (
    <>
      <PageHeader
        title={item.title}
        badge={<StatusBadge status={item.status} />}
        subtitle={[
          item.category || "Multi-party agreement",
          item.reference && "Reference " + item.reference,
          "Version " + item.current_version,
        ]
          .filter(Boolean)
          .join(" · ")}
        breadcrumbs={[{ label: "Agreements", href: "/agreements" }, { label: item.title }]}
        actions={
          <>
            {actions
              .filter((a) => a !== "resend_invitations")
              .sort((a, b) => Number(PRIMARY.includes(b)) - Number(PRIMARY.includes(a)))
              .map((name) => (
                <Button
                  key={name}
                  variant={
                    PRIMARY.includes(name)
                      ? "primary"
                      : MODES[name]?.danger
                        ? "danger"
                        : "secondary"
                  }
                  icon={name === "sign" ? "signature" : name === "revise" ? "pen" : undefined}
                  busy={busy === name}
                  onClick={() =>
                    name === "review"
                      ? void run(name, () => act(name))
                      : setMode(name)
                  }
                >
                  {ACTION_LABELS[name] || titleCase(name)}
                </Button>
              ))}
          </>
        }
      />
      {flowIndex >= 0 && (
        <ol className="lm-ag-flow" aria-label="Agreement progress">
          {FLOW.map((status, index) => (
            <li
              key={status}
              data-state={index < flowIndex ? "done" : index === flowIndex ? "current" : "todo"}
              aria-current={index === flowIndex ? "step" : undefined}
            >
              {statusLabel(status)}
            </li>
          ))}
        </ol>
      )}
      <div className="lm-stack" style={{ marginBottom: 18 }}>
        <Alert
          tone={
            ["DECLINED", "WITHDRAWN", "TERMINATED", "EXPIRED"].includes(item.status)
              ? "warning"
              : ["ACTIVE", "COMPLETED", "FULLY_SIGNED"].includes(item.status)
                ? "success"
                : "info"
          }
          title={statusLabel(item.status)}
        >
          {explain(item, mine, creator)}
        </Alert>
        {item.drafting_only && (
          <Alert tone="neutral">
            You drafted this agreement and are not one of its parties, so you are
            not asked to approve or sign it.
          </Alert>
        )}
      </div>
      <Tabs
        label="Agreement sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "document", label: "Document" },
          { id: "parties", label: "Parties", count: parties.length },
          { id: "versions", label: "Versions", count: versions.length },
          { id: "signatures", label: "Signatures & approvals" },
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
                      ["Type", item.category],
                      ["Reference", item.reference],
                      ["Effective", termText("effective_date", current.terms)],
                      ["Expires", termText("expiry_date", current.terms)],
                      ["Fees", termText("fees", current.terms)],
                      ["Author", item.people?.[item.creator_id || ""]],
                      ["Approvals", approved + " of " + signers],
                      ["Signatures", signed + " of " + signers],
                    ]}
                  />
                </Card>
                {item.relationship_id && (
                  <Button variant="secondary" href={"/workspaces/" + item.relationship_id} icon="users">
                    Open workspace
                  </Button>
                )}
                <Button variant="secondary" icon="download" onClick={() => window.print()}>
                  Print or save as PDF
                </Button>
              </aside>
            </div>
          ) : (
            <EmptyState icon="scroll" title="This version could not be displayed." />
          ))}
        {tab === "parties" && (
          <Card
            title="Parties"
            flush
            actions={
              actions.includes("resend_invitations") && (
                <Button
                  variant="secondary"
                  size="small"
                  icon="mail"
                  onClick={() => setMode("resend_invitations")}
                >
                  Resend invitations
                </Button>
              )
            }
          >
            <div className="lm-table-wrap">
              <table className="lm-table responsive">
                <thead>
                  <tr>
                    <th>Party</th>
                    <th>Role</th>
                    <th>Invitation</th>
                    <th>Approval (v{item.current_version})</th>
                    <th>Signature</th>
                  </tr>
                </thead>
                <tbody>
                  {parties.map((party) => {
                    const approval =
                      party.approval_version === item.current_version ? party.approval : "PENDING";
                    return (
                      <tr key={party.id}>
                        <td data-label="Party">
                          <span style={{ minWidth: 0, display: "block" }}>
                            <span className="lm-strong" dir="auto">
                              {party.name}
                              {party.id === item.my_party_id && " (you)"}
                            </span>
                            <span
                              className="lm-tiny lm-subtle"
                              style={{ display: "block", overflowWrap: "anywhere" }}
                            >
                              {[party.email, party.organization, party.phone]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                        </td>
                        <td data-label="Role">
                          {party.role}
                          {!party.signatory && (
                            <span className="lm-tiny lm-subtle"> · not signing</span>
                          )}
                        </td>
                        <td data-label="Invitation">
                          <StatusBadge
                            status={
                              item.status === "DRAFT" && party.invite_status === "PENDING"
                                ? "NOT_SENT"
                                : party.invite_status
                            }
                          />
                        </td>
                        <td data-label="Approval">
                          {party.signatory ? (
                            <span>
                              <StatusBadge status={approval} />
                              {party.approval_note &&
                                party.approval_version === item.current_version && (
                                  <span
                                    className="lm-tiny lm-muted"
                                    style={{ display: "block", marginTop: 4 }}
                                    dir="auto"
                                  >
                                    “{party.approval_note}”
                                  </span>
                                )}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td data-label="Signature">
                          {!party.signatory ? (
                            "—"
                          ) : party.signed_version === item.current_version ? (
                            <Badge tone="success">Signed</Badge>
                          ) : party.signed_version ? (
                            <Badge tone="warning">Signed v{party.signed_version} only</Badge>
                          ) : (
                            <Badge>Not signed</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
        {tab === "versions" && (
          <VersionsPanel
            versions={versions}
            clauses={PARTY_CLAUSES}
            meta={PARTY_META}
            current={item.current_version}
            active={item.active_version}
            signed={signedVersions}
            people={item.people}
            renderSheet={sheet}
          />
        )}
        {tab === "signatures" && (
          <div className="lm-stack">
            <div className="lm-cols-2">
              <Card title="Approvals for the current version">
                <div className="lm-stack tight">
                  <div className="lm-progress" data-tone="success">
                    <i style={{ width: (signers ? (approved / signers) * 100 : 0) + "%" }} />
                  </div>
                  <p className="lm-small lm-muted">
                    {approved} of {signers} signing parties approved version{" "}
                    {item.current_version}.
                  </p>
                </div>
              </Card>
              <Card title="Signatures on the current version">
                <div className="lm-stack tight">
                  <div className="lm-progress" data-tone="success">
                    <i style={{ width: (signers ? (signed / signers) * 100 : 0) + "%" }} />
                  </div>
                  <p className="lm-small lm-muted">
                    {signed} of {signers} signing parties signed version{" "}
                    {item.current_version}.
                  </p>
                </div>
              </Card>
            </div>
            <Card title="Signature and confirmation records" flush>
              <AcceptanceRecords acceptances={acceptances} roles={roles} />
            </Card>
          </div>
        )}
        {tab === "history" && (
          <Card title="Audit history">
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
        reason={
          confirm?.reason
            ? {
                label: confirm.reason === "required" ? "Reason" : "Note for the other parties",
                required: confirm.reason === "required",
              }
            : undefined
        }
        onConfirm={(reason) => act(mode, { reason })}
      >
        {confirm?.text}
      </ConfirmDialog>
      <SignDialog
        open={mode === "sign"}
        onClose={() => setMode("")}
        version={current}
        accountName={user?.name || ""}
        withPassword
        onSign={(fields) => act("sign", fields)}
      />
      {mode === "revise" && current && (
        <ReviseDialog
          terms={current.terms}
          wakeel={user?.role === "wakeel"}
          onClose={() => setMode("")}
          onSubmit={(terms, reason) => act("revise", { terms, reason })}
        />
      )}
    </>
  );
}

/** Signing dialog shared by both agreement kinds. */
export function SignDialog({
  open,
  onClose,
  version,
  accountName,
  withPassword,
  onSign,
}: {
  open: boolean;
  onClose: () => void;
  version?: { number: number; digest: string };
  accountName: string;
  /** Multi-party agreements re-check the account password at signing. */
  withPassword?: boolean;
  onSign: (fields: Record<string, unknown>) => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={"Sign version " + (version?.number ?? "")}
      description="Read the whole document before you sign. Your signature applies to this exact version only."
    >
      {version && (
        <>
          <div className="lm-ag-digest">
            <span className="lm-tiny lm-subtle">
              Version {version.number} · SHA-256 fingerprint
            </span>
            <code>{version.digest}</code>
          </div>
          <Alert tone="warning" title="About electronic signing">
            {SIGNING_NOTICE}
          </Alert>
          <Form
            submit={"Sign version " + version.number}
            onCancel={onClose}
            onSubmit={async (form) => {
              const name = text(form, "signed_name");
              if (name.toLowerCase() !== accountName.toLowerCase())
                throw new Error(
                  "Type your full account name exactly as shown: " + accountName + ".",
                );
              await onSign({
                signed_name: name,
                consent: form.get("consent") === "on",
                version_digest: version.digest,
                ...(withPassword ? { password: String(form.get("password") || "") } : {}),
              });
              onClose();
            }}
          >
            <Field
              name="signed_name"
              label="Type your full name"
              hint={"Exactly as on your account: " + accountName}
              autoComplete="off"
              maxLength={120}
            />
            {withPassword && (
              <PasswordField
                name="password"
                label="Account password"
                autoComplete="current-password"
                hint="Confirms that it is really you signing."
              />
            )}
            <label className="lm-check">
              <input type="checkbox" name="consent" required />
              <span>
                I have read version {version.number} in full and agree to be
                bound by its terms.
              </span>
            </label>
          </Form>
        </>
      )}
    </Dialog>
  );
}

function ReviseDialog({
  terms,
  wakeel,
  onClose,
  onSubmit,
}: {
  terms: TermValues;
  wakeel: boolean;
  onClose: () => void;
  onSubmit: (terms: Record<string, string | null>, reason: string) => Promise<void>;
}) {
  const [values, setValues] = useState<Values>(() => fromTerms(terms));
  const [errors, setErrors] = useState<Errors>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (name: string, value: string) =>
    setValues((current) => ({ ...current, [name]: value }));
  async function submit() {
    if (busy) return;
    const found = { ...validateBasics(values), ...validateTerms(values) };
    if (reason.trim().length < 5) found.reason = "Explain the revision in at least 5 characters.";
    setErrors(found);
    if (Object.keys(found).length) {
      setError("Please check the highlighted fields.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(toPayload(values), reason.trim());
      onClose();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      wide
      onClose={busy ? () => {} : onClose}
      title="Revise the terms"
      description="Saving creates a new version. Earlier versions and any signatures on them stay in the history, and every party approves the new text again."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button busy={busy} onClick={() => void submit()}>
            Publish new version
          </Button>
        </>
      }
    >
      <label className="lm-field">
        <span>What changed and why</span>
        <textarea
          value={reason}
          rows={2}
          maxLength={2000}
          aria-invalid={Boolean(errors.reason) || undefined}
          onChange={(event) => setReason(event.target.value)}
        />
        {errors.reason && (
          <span className="lm-error" role="alert">
            {errors.reason}
          </span>
        )}
      </label>
      <BasicsEditor values={values} errors={errors} set={set} />
      <TermsEditor values={values} errors={errors} set={set} wakeel={wakeel} />
      {error && <Alert tone="danger">{error}</Alert>}
    </Dialog>
  );
}

/* ------------------------------------------------------------ invitations */
export function Invitations() {
  const router = useRouter();
  const toast = useToast();
  const result = useData<Invitation[]>("/agreement-invitations");
  const { busy, run } = useAction();
  const [declining, setDeclining] = useState<Invitation | null>(null);
  return (
    <>
      <PageHeader
        title="Agreement invitations"
        subtitle="For confidentiality, an agreement’s contents are shown only after you accept its invitation."
        breadcrumbs={[{ label: "Agreements", href: "/agreements" }, { label: "Invitations" }]}
      />
      <Card flush>
        <DataState
          result={result}
          empty={
            <EmptyState icon="mail" title="No open invitations">
              When someone names you as a party to an agreement, the invitation
              appears here and in your email.
            </EmptyState>
          }
        >
          {(rows) => (
            <div className="lm-list">
              {rows.map((invitation) => (
                <div className="lm-list-item lm-ag-invite" key={invitation.id}>
                  <span className="lm-list-main">
                    <span className="lm-strong">
                      {invitation.inviter} invited you as {invitation.role}
                    </span>
                    <span className="lm-tiny lm-subtle">
                      {invitation.signatory ? "Signing party" : "Non-signing party"}
                      {invitation.invited_at && " · " + relative(invitation.invited_at)}
                    </span>
                  </span>
                  <span className="lm-row">
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => setDeclining(invitation)}
                    >
                      Decline
                    </Button>
                    <Button
                      size="small"
                      busy={busy === invitation.id}
                      onClick={() =>
                        void run(invitation.id, async () => {
                          const response = await api<{ agreement_id: string | null }>(
                            "/agreement-invitations/" + invitation.id + "/accept",
                            {},
                          );
                          toast.success("Invitation accepted.");
                          if (response.agreement_id)
                            router.push("/agreements/" + response.agreement_id);
                          else await result.reload();
                        })
                      }
                    >
                      Accept and view
                    </Button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </DataState>
      </Card>
      <ConfirmDialog
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title="Decline this invitation?"
        confirmLabel="Decline invitation"
        danger
        onConfirm={async () => {
          await api("/agreement-invitations/" + declining!.id + "/decline", {});
          toast.success("Invitation declined.");
          await result.reload();
        }}
      >
        {declining?.inviter} will be told that you declined. You will not see the
        agreement and cannot be added to it again without a new invitation.
      </ConfirmDialog>
    </>
  );
}

const INVITE_KEY = "legalmind-invite";
/** Landing page for the emailed invitation link. The token is never shown. */
export function InviteLanding() {
  const { user, loading } = useSession();
  const router = useRouter();
  const toast = useToast();
  const { busy, run } = useAction();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [declined, setDeclined] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    // Keep the token across the sign-in redirect, and out of the address bar.
    let found = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
    try {
      if (found) sessionStorage.setItem(INVITE_KEY, found);
      else found = sessionStorage.getItem(INVITE_KEY) || "";
    } catch {}
    if (window.location.hash) history.replaceState(null, "", window.location.pathname);
    // Deferred: the token only exists in the browser, after hydration.
    const timer = setTimeout(() => setToken(found), 0);
    return () => clearTimeout(timer);
  }, []);
  async function respond(action: "accept" | "decline", reason = "") {
    setError("");
    try {
      const response = await api<{ agreement_id: string | null }>(
        "/agreement-invitations/respond",
        { token, action, reason },
      );
      try {
        sessionStorage.removeItem(INVITE_KEY);
      } catch {}
      if (action === "accept" && response.agreement_id) {
        toast.success("Invitation accepted.");
        router.replace("/agreements/" + response.agreement_id);
      } else setDeclined(true);
    } catch (e) {
      // Accept shows the problem inline; the decline dialog shows it itself.
      if (action === "decline") throw e;
      setError(errorMessage(e));
    }
  }
  const next = "?next=" + encodeURIComponent("/agreements/invite");
  return (
    <div className="lm-card lm-ag-landing">
      <span className="lm-empty-icon">
        <Icon name="mail" size={20} />
      </span>
      <h1>Agreement invitation</h1>
      {token === null || loading ? (
        <span className="lm-spinner" role="status" aria-label="Loading" />
      ) : declined ? (
        <>
          <p className="lm-muted">
            You declined this invitation. The person who invited you has been
            told.
          </p>
          <Button variant="secondary" href={user ? "/dashboard" : "/"}>
            Continue
          </Button>
        </>
      ) : !token ? (
        <>
          <Alert tone="warning">
            This page needs the invitation link from your email. Open the link
            again, or check your open invitations after signing in.
          </Alert>
          <Button variant="secondary" href={user ? "/agreements/invitations" : "/login"}>
            {user ? "View my invitations" : "Log in"}
          </Button>
        </>
      ) : !user ? (
        <>
          <p className="lm-muted">
            You have been invited to take part in an agreement on LegalMind. To
            keep it confidential, the agreement is shown only after you sign in
            and accept.
          </p>
          <Alert tone="info">
            Use the email address that received this invitation. An account with
            a different address cannot open it.
          </Alert>
          <div className="lm-row" style={{ justifyContent: "center" }}>
            <Button href={"/login" + next}>Log in</Button>
            <Button variant="secondary" href={"/register" + next}>
              Create an account
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="lm-muted">
            You are signed in as <span className="lm-strong">{user.email}</span>.
            Accept to become a party and view the agreement, or decline.
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="lm-row" style={{ justifyContent: "center" }}>
            <Button variant="secondary" onClick={() => setConfirming(true)}>
              Decline
            </Button>
            <Button
              busy={busy === "accept"}
              onClick={() => void run("accept", () => respond("accept"))}
            >
              Accept invitation
            </Button>
          </div>
          <p className="lm-tiny lm-subtle">
            Accepting does not sign the agreement. Approval and signing are
            separate steps.{" "}
            <Link href="/agreements/invitations">View all invitations</Link>
          </p>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Decline this invitation?"
        confirmLabel="Decline invitation"
        danger
        reason={{ label: "Reason" }}
        onConfirm={(reason) => respond("decline", reason)}
      >
        The person who invited you will be told. This link will stop working.
      </ConfirmDialog>
    </div>
  );
}
