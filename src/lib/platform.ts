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
};
export type Agreement = {
  id: string;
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
  agreements?: Agreement[];
  people?: Record<string, string>;
  updates?: {
    actor_id: string;
    id: string;
    note: string;
    status: string;
    important_date: string | null;
    created_at: string;
  }[];
  attachments?: { id: string; filename: string }[];
};
export type Review = {
  id: string;
  rating: number;
  body: string;
  created_at: string;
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
  users: (User & { active: boolean })[];
  wakeels: NonNullable<User["professional"] & { user_id: string }>[];
  reports: Report[];
  disputes: Agreement[];
  audit: { id: string; action: string; detail: string; created_at: string }[];
  counts: Record<string, number>;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/platform" + path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers:
      body instanceof FormData
        ? { "X-LegalMind-Client": "web" }
        : { "Content-Type": "application/json", "X-LegalMind-Client": "web" },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  const data = await response
    .json()
    .catch(() => ({ detail: "The service returned an unreadable response." }));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("session-ended"));
    const detail =
      typeof data.detail === "string"
        ? data.detail
        : "Please check the form fields and try again.";
    const fields: Record<string, string> = {};
    if (Array.isArray(data.detail))
      for (const issue of data.detail) {
        const key = issue.loc?.at(-1);
        if (typeof key === "string")
          fields[key] = String(issue.msg || "Check this value").replace(
            /^Value error, /,
            "",
          );
      }
    throw new ApiError(detail, response.status, fields);
  }
  if (body !== undefined) {
    window.dispatchEvent(
      new CustomEvent("platform-mutation", { detail: { path } }),
    );
  }
  return data as T;
}
export function label(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}
export function date(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
