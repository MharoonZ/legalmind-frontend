import type { AskResponse } from "./ask";

export type User = {
  id: string;
  name: string;
  email: string;
  role: "user" | "wakeel" | "admin";
  city: string;
  professional?: {
    bar_number: string;
    specialization: string;
    experience: number;
    biography: string;
    verification: string;
    verification_reason: string;
    qualifications?: string;
    services?: string;
    fees?: string;
  };
};
export type ChatMessage = {
  id: string;
  question: string;
  response: AskResponse;
  request_id?: string;
};
export type Chat = {
  id: string;
  title: string;
  title_status?: string;
  messages?: ChatMessage[];
  has_more?: boolean;
};
export type Wakeel = {
  id: string;
  user_id: string;
  name: string;
  city: string;
  bar_number: string;
  specialization: string;
  experience: number;
  biography: string;
  verification: string;
  qualifications?: string;
  services?: string;
  fees?: string;
  rating: number | null;
  review_count: number;
  reviews?: Review[];
};
export type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};
export type Conversation = {
  id: string;
  user_id: string;
  wakeel_id: string;
  peer_name: string;
  unread: number;
  preview?: string;
  updated_at?: string;
  relationship_id?: string | null;
  messages?: Message[];
};
export type Preparation = {
  id: string;
  conversation_id: string;
  title: string;
  requirements: string;
  status: string;
};
export type Terms = {
  title: string;
  description: string;
  scope: string;
  deliverables: string;
  fees: string;
  currency: string;
  payment_terms: string;
  start_date: string;
  completion_date: string;
  user_responsibilities: string;
  wakeel_responsibilities: string;
  conditions: string;
  required_documents: string;
  other_terms: string;
};
export type Version = {
  id: string;
  number: number;
  terms: Terms;
  digest: string;
  created_at: string;
};
export type AgreementEvent = {
  actor_id: string;
  id: string;
  action: string;
  from_status: string;
  to_status: string;
  reason: string;
  version: number;
  created_at: string;
};
export type Acceptance = {
  id: string;
  user_id: string;
  version: number;
  kind: string;
  signed_name: string;
  created_at: string;
  digest: string;
  evidence?: Record<string, string> | null;
};
export type Party = {
  id: string;
  account_id: string | null;
  email: string;
  name: string;
  phone: string;
  role: string;
  organization: string;
  identification: string;
  address: string;
  signatory: boolean;
  invite_status: "PENDING" | "ACCEPTED" | "DECLINED";
  invited_at: string | null;
  responded_at: string | null;
  approval: "PENDING" | "APPROVED" | "CHANGES_REQUESTED" | "REJECTED";
  approval_version: number | null;
  approval_note: string;
  signed_version: number | null;
};
/** Terms of a multi-party agreement version (see PartyTerms in the API). */
export type PartyTerms = {
  title: string;
  agreement_type: string;
  category: string;
  description: string;
  scope: string;
  obligations: string;
  deliverables: string;
  fees: string | null;
  currency: string;
  payment_terms: string;
  payment_schedule: string;
  start_date: string | null;
  effective_date: string;
  expiry_date: string | null;
  completion_date: string | null;
  party_responsibilities: string;
  wakeel_responsibilities: string;
  conditions: string;
  required_documents: string;
  confidentiality: string;
  termination: string;
  dispute_resolution: string;
  governing_law: string;
  renewal: string;
  other_terms: string;
};
export type Invitation = {
  id: string;
  role: string;
  signatory: boolean;
  invited_at: string;
  inviter: string;
};
export type Agreement = {
  id: string;
  /** "service" (client and Wakeel) or "multi_party". */
  kind?: "service" | "multi_party";
  creator_id?: string | null;
  relationship_id?: string | null;
  category?: string;
  reference?: string;
  updated_at?: string;
  created_at?: string;
  parties?: Party[];
  /** Multi-party only: actions the signed-in account may take now. */
  actions?: string[];
  my_party_id?: string | null;
  drafting_only?: boolean;
  conversation_id: string;
  title: string;
  status: string;
  current_version: number;
  active_version: number | null;
  revision: number;
  user_id: string;
  wakeel_id: string;
  expires_on?: string | null;
  cases?: Case[];
  people?: Record<string, string>;
  versions?: Version[];
  events?: AgreementEvent[];
  acceptances?: Acceptance[];
};
export type CaseUpdate = {
  actor_id: string;
  id: string;
  note: string;
  status: string;
  from_status?: string | null;
  /** update | status | fee | payment | deadline | document */
  kind?: string;
  important_date: string | null;
  created_at: string;
};
export type CaseFee = {
  id: string;
  proposed_by: string;
  amount: string;
  fee_type: string;
  currency: string;
  advance: string | null;
  schedule: string;
  expenses: string;
  note: string;
  status: "PROPOSED" | "ACCEPTED" | "REJECTED" | "SUPERSEDED";
  decision_note: string;
  created_at: string;
  decided_at: string | null;
};
export type CasePayment = {
  id: string;
  recorded_by: string;
  amount: string;
  method: string;
  reference: string;
  note: string;
  status: "PENDING" | "CONFIRMED" | "REJECTED";
  created_at: string;
};
export type CaseDeadline = {
  id: string;
  case_id: string;
  title: string;
  kind: string;
  due_on: string;
  done: boolean;
};
export type Rating = {
  id: string;
  overall: number;
  scores: Record<string, number>;
  body: string;
  created_at: string;
};
export type Document = {
  id: string;
  filename: string;
  title?: string;
  kind?: string;
  description?: string;
  size?: number;
  content_type?: string;
  uploader_id?: string;
  uploader_name?: string;
  case_id?: string | null;
  case_title?: string | null;
  relationship_id?: string | null;
  hiring_request_id?: string | null;
  context?: string;
  created_at?: string;
};
export type Case = {
  conversation_id?: string | null;
  allowed_statuses?: string[];
  id: string;
  agreement_id: string | null;
  title: string;
  description: string;
  status: string;
  important_date: string | null;
  user_id: string;
  wakeel_id: string;
  peer_name?: string;
  relationship_id?: string | null;
  proposed_by?: string | null;
  category?: string;
  subcategory?: string;
  legal_issue?: string;
  priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  jurisdiction?: string;
  court?: string;
  reference_number?: string;
  opposing_party?: string;
  details?: Record<string, string>;
  fee_type?: string;
  proposed_fee?: string | null;
  agreed_fee?: string | null;
  currency?: string;
  payment_status?: "UNPAID" | "PARTIAL" | "PAID";
  proposed_start?: string | null;
  agreed_start?: string | null;
  expected_completion?: string | null;
  completion_summary?: string;
  completed_at?: string | null;
  closed_at?: string | null;
  created_at?: string;
  updated_at?: string;
  /** Actions the signed-in participant may take now (engagement cases). */
  actions?: string[];
  fees?: CaseFee[];
  payments?: CasePayment[];
  deadlines?: CaseDeadline[];
  paid?: number;
  rating?: Rating | null;
  can_rate?: boolean;
  relationship_status?: string | null;
  agreements?: Agreement[];
  people?: Record<string, string>;
  updates?: CaseUpdate[];
  attachments?: Document[];
};
export type HiringRequest = {
  id: string;
  user_id: string;
  wakeel_id: string;
  conversation_id: string;
  relationship_id: string | null;
  category: string;
  requirements: string;
  description: string;
  communication: string;
  budget: string | null;
  notes: string;
  status: "PENDING" | "UNDER_DISCUSSION" | "ACCEPTED" | "REJECTED" | "CANCELLED";
  response_reason: string;
  created_at: string;
  updated_at: string;
  peer_name?: string;
  people?: Record<string, string>;
  documents?: Document[];
  actions?: string[];
};
export type Relationship = {
  id: string;
  user_id: string;
  wakeel_id: string;
  conversation_id: string;
  hiring_request_id: string | null;
  status: "ACTIVE" | "TERMINATION_REQUESTED" | "UNDER_REVIEW" | "ENDED";
  termination_requested_by: string | null;
  termination_reason: string;
  termination_requested_at: string | null;
  termination_note: string;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
  peer_name?: string;
  peer_city?: string;
  specialization?: string;
  open_cases?: number;
  people?: Record<string, string>;
  hiring_request?: HiringRequest | null;
  cases?: Case[];
  agreements?: Agreement[];
  documents?: Document[];
  timeline?: {
    id: string;
    actor_id: string;
    summary: string;
    href: string;
    created_at: string;
  }[];
  summary?: {
    open_cases: { id: string; title: string; status: string }[];
    case_count: number;
    pending_payments: number;
    financial: Record<
      string,
      { agreed: number; paid: number; outstanding: number }
    >;
  };
  rating?: Rating | null;
  actions?: string[];
  can_rate?: boolean;
};
export type DashboardData = {
  counts: Record<string, number>;
  deadlines: (CaseDeadline & { case_title: string })[];
  messages: {
    conversation_id: string;
    peer_name: string;
    updated_at: string;
    preview: string;
    unread: boolean;
  }[];
  activity: Notification[];
  attention: { id: string; title: string; status: string; updated_at: string }[];
};
export type CalendarItem = {
  id: string;
  case_id: string;
  case_title: string;
  title: string;
  kind: string;
  date: string;
  done: boolean;
};
export type Review = {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  /** agreement | case | engagement */
  kind?: string;
  scores?: Record<string, number>;
};
export type Notification = {
  id: string;
  title: string;
  href: string;
  read_at: string | null;
  created_at: string;
};
export type Report = {
  id: string;
  reason: string;
  status: string;
  resolution: string;
  messages?: Message[];
};
export type Admin = {
  users: (User & { active: boolean; created_at?: string })[];
  wakeels: NonNullable<User["professional"] & { user_id: string }>[];
  reports: Report[];
  disputes: Agreement[];
  audit: { id: string; action: string; detail: string; created_at: string }[];
  counts: Record<string, number>;
};

/** Normalised API failure. `message` is always safe to show to the person. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
    /** Machine-readable reason when the API provides one (e.g. otp_expired). */
    public code = "",
    public data: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
  /** True when retrying the same request may succeed. */
  get retryable() {
    return [0, 408, 429, 500, 502, 503, 504].includes(this.status);
  }
}
/** Fallback wording per status, used only when the API gives no safe detail. */
const STATUS_MESSAGES: Record<number, string> = {
  0: "Unable to connect. Check your internet connection and try again.",
  400: "This request could not be processed. Check the details and try again.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to perform this action.",
  404: "This item could not be found. It may have been removed.",
  408: "The request took too long. Please try again.",
  409: "This item changed while you were working. Reload and try again.",
  413: "The selected file exceeds the allowed size.",
  415: "This file type is not supported.",
  422: "Please check the highlighted fields and try again.",
  429: "Too many attempts. Please wait a moment and try again.",
  500: "We could not complete your request. Please try again later.",
  502: "The service is temporarily unavailable. Please try again shortly.",
  503: "The service is temporarily unavailable. Please try again shortly.",
  504: "The request took too long. Please try again.",
};
const GENERIC_DETAILS = new Set([
  "Internal server error",
  "Not Found",
  "Method Not Allowed",
  "Request body is too large.",
]);
export function statusMessage(status: number) {
  return (
    STATUS_MESSAGES[status] ||
    (status >= 500 ? STATUS_MESSAGES[500] : STATUS_MESSAGES[400])
  );
}
/** A readable sentence for a failed guest question; `detail` may be text, a list of field issues or missing. */
export function guestAskError(status: number, detail: unknown) {
  if (typeof detail === "string" && detail && !GENERIC_DETAILS.has(detail))
    return detail;
  if (Array.isArray(detail)) {
    const message = String(detail[0]?.msg || "").replace(/^Value error, /, "");
    if (message) return message.endsWith(".") ? message : message + ".";
  }
  return status === 429
    ? STATUS_MESSAGES[429]
    : "Unable to get an answer. Please retry.";
}
/** Any thrown value -> a sentence that is safe and useful to display. */
export function errorMessage(error: unknown, fallback?: string) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.name !== "TypeError" && error.message)
    return error.message;
  return fallback || STATUS_MESSAGES[0];
}
const REQUEST_TIMEOUT = 30_000;
// Legal-library reviews read a whole law's audit from the database. On a distant
// database that can pass thirty seconds, so these calls wait almost as long as
// the server-side proxy does (90 s) instead of giving up first.
const LIBRARY_PREFIX = "/admin/corpus/";
const LIBRARY_TIMEOUT = 85_000;
// An answer may take the backend its full 60 s budget and is saved when it
// finishes, so the browser must not give up on it after thirty seconds.
const ANSWER_PATH = /^\/chats\/[^/]+\/ask$/;
export function requestTimeout(path: string, upload = false) {
  if (upload) return 120_000;
  return path.startsWith(LIBRARY_PREFIX) || ANSWER_PATH.test(path)
    ? LIBRARY_TIMEOUT
    : REQUEST_TIMEOUT;
}
/** One signal that aborts when any input aborts; `AbortSignal.any` is missing in Safari before 17.4. */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  if (typeof AbortSignal.any === "function") return AbortSignal.any(signals);
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), {
      once: true,
    });
  }
  return controller.signal;
}
/** The page to open after signing in: `next` only when it stays on this site. */
export function safeNext(next: string | null, origin: string, fallback = "/dashboard") {
  if (!next || !next.startsWith("/")) return fallback;
  try {
    // Parse it the way the browser will, so "/\t/other.site" cannot pass as a path.
    const url = new URL(next, origin);
    return url.origin === origin ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}
export async function api<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const upload = body instanceof FormData;
  const timeout = AbortSignal.timeout(requestTimeout(path, upload));
  let response: Response;
  try {
    response = await fetch("/api/platform" + path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal: signal ? anySignal([signal, timeout]) : timeout,
      headers: upload
        ? { "X-LegalMind-Client": "web" }
        : { "Content-Type": "application/json", "X-LegalMind-Client": "web" },
      body: body === undefined ? undefined : upload ? body : JSON.stringify(body),
    });
  } catch (error) {
    // A caller-initiated abort is not a failure to report.
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError(STATUS_MESSAGES[408], 408);
    throw new ApiError(
      typeof navigator !== "undefined" && navigator.onLine === false
        ? "You appear to be offline. Check your internet connection and try again."
        : STATUS_MESSAGES[0],
      0,
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("session-ended"));
    const fields: Record<string, string> = {};
    let detail = "";
    if (typeof data?.detail === "string" && !GENERIC_DETAILS.has(data.detail))
      detail = data.detail;
    else if (Array.isArray(data?.detail)) {
      for (const issue of data.detail) {
        const message = String(issue.msg || "Check this value").replace(
          /^Value error, /,
          "",
        );
        const key = issue.loc?.at(-1);
        // Model-level rules have no field; show them as the form message.
        if (typeof key === "string" && key !== "body" && key !== "terms")
          fields[key] = message;
        else detail ||= message.endsWith(".") ? message : message + ".";
      }
      detail ||= STATUS_MESSAGES[422];
    }
    throw new ApiError(
      detail || statusMessage(response.status),
      response.status,
      fields,
      typeof data?.code === "string" ? data.code : "",
      data && typeof data === "object" ? data : {},
    );
  }
  if (data === null)
    throw new ApiError("The service returned an unreadable response.", 502);
  if (body !== undefined) {
    window.dispatchEvent(
      new CustomEvent("platform-mutation", { detail: { path } }),
    );
  }
  return data as T;
}
/** Download a private document through the authenticated proxy. */
export async function download(path: string, filename: string) {
  let response: Response;
  try {
    response = await fetch("/api/platform" + path, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { "X-LegalMind-Client": "web" },
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ApiError(STATUS_MESSAGES[0], 0);
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(
      typeof data?.detail === "string"
        ? data.detail
        : statusMessage(response.status),
      response.status,
    );
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_ACCEPT = ".pdf,.docx,.png,.jpg,.jpeg";
/** Client-side pre-check; the server validates the real file contents again. */
export function fileProblem(file: File) {
  if (!file.size) return "The selected file is empty.";
  if (file.size > MAX_FILE_BYTES)
    return "The selected file exceeds the 5 MB limit.";
  if (!/\.(pdf|docx|png|jpe?g)$/i.test(file.name))
    return "This file type is not supported. Upload a PDF, Word (.docx), PNG or JPEG file.";
  return "";
}
export function label(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}
/** "AWAITING_CLIENT_INFORMATION" -> "Awaiting client information" */
export function title(value: string) {
  const text = label(value);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
export function date(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
/** Calendar date (YYYY-MM-DD or ISO timestamp) without a time. */
export function day(value?: string | null) {
  if (!value) return "—";
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(value + "T00:00:00")
    : new Date(value);
  return parsed.toLocaleDateString(undefined, { dateStyle: "medium" });
}
export function relative(value: string) {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return Math.floor(seconds / 60) + "m ago";
  if (seconds < 86400) return Math.floor(seconds / 3600) + "h ago";
  if (seconds < 7 * 86400) return Math.floor(seconds / 86400) + "d ago";
  return day(value);
}
export function money(
  value: string | number | null | undefined,
  currency = "PKR",
) {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return (
    currency +
    " " +
    amount.toLocaleString(undefined, {
      minimumFractionDigits: amount % 1 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}
export function fileSize(bytes?: number) {
  if (!bytes) return "";
  return bytes < 1024 * 1024
    ? Math.max(1, Math.round(bytes / 1024)) + " KB"
    : (bytes / 1024 / 1024).toFixed(1) + " MB";
}
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
export const CASE_CATEGORIES = [
  "Property dispute",
  "Family dispute",
  "Divorce matter",
  "Criminal matter",
  "Civil dispute",
  "Inheritance dispute",
  "Employment dispute",
  "Business dispute",
  "Consumer complaint",
  "Money recovery",
  "Legal notice",
  "Other",
] as const;
export const AGREEMENT_TYPES = [
  "Legal service agreement",
  "Partnership agreement",
  "Sale agreement",
  "Rental / tenancy agreement",
  "Employment agreement",
  "Non-disclosure agreement",
  "Loan agreement",
  "Settlement agreement",
  "Other",
] as const;
export const DOCUMENT_KINDS = [
  "evidence",
  "court_filing",
  "identity",
  "contract",
  "correspondence",
  "invoice",
  "deliverable",
  "other",
] as const;
