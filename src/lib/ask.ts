import { z } from "zod";

export const MAX_QUESTION_LENGTH = 4000;
export const FOLLOW_UP_SEPARATOR = "\nFollow-up information: ";
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const citationSchema = z.object({
  evidence_id: z.string(),
  publication_id: z.uuid(),
  legal_version_id: z.uuid(),
  revision_id: z.uuid(),
  provision_id: z.uuid(),
  chunk_id: z.uuid().nullable(),
  law: z.string(),
  edition: z.string(),
  jurisdiction: z.string(),
  kind: z.string(),
  label: z.string().nullable(),
  reference_path: z.string().nullable(),
  quote: z.string(),
  source_span_id: z.uuid(),
  file_id: z.uuid(),
  file_sha256: z.string(),
  filename: z.string(),
  page_index: z.number().int().positive(),
  source_url: z.string().nullable(),
});

const responseSchema = z
  .object({
    status: z.enum([
      "answered",
      "partial",
      "clarification_needed",
      "insufficient_evidence",
      "service_unavailable",
    ]),
    question: z.string(),
    answer: z.string(),
    publication_id: z.uuid().nullable(),
    claims: z.array(
      z.object({
        text: z.string(),
        evidence_id: z.string(),
        citation_indexes: z.array(z.number().int().nonnegative()),
      }),
    ),
    citations: z.array(citationSchema),
    clarification_question: z.string().nullable(),
    clarification_options: z.array(z.record(z.string(), z.unknown())),
    limitations: z.array(z.string()),
    missing_support: z.string().nullable(),
  })
  .superRefine((body, ctx) => {
    for (const [index, claim] of body.claims.entries()) {
      if (
        claim.citation_indexes.some((value) => value >= body.citations.length)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Invalid citation index",
          path: ["claims", index],
        });
      }
    }
  });

export type AskResponse = z.infer<typeof responseSchema>;
export type Citation = z.infer<typeof citationSchema>;
export type AskPayload = {
  question: string;
  law?: string;
  context?: { previous_query?: string; instrument_id?: string; law?: string };
  history?: { role: "user" | "assistant"; content: string }[];
};
export class AskError extends Error {}

export function resolvedQuestion(payload: AskPayload): string {
  return payload.context?.previous_query
    ? `${payload.context.previous_query}${FOLLOW_UP_SEPARATOR}${payload.question}`
    : payload.question;
}

export function validateQuestion(payload: AskPayload): string | null {
  const question = payload.question.trim();
  if (!question || !/[\p{L}\p{N}]/u.test(question)) {
    return "Write a message including a letter or number.";
  }
  if (
    Array.from(resolvedQuestion({ ...payload, question })).length >
    MAX_QUESTION_LENGTH
  ) {
    return "Keep the question and any earlier follow-up context within 4,000 characters. Start a new question if needed.";
  }
  return null;
}

export { safeSourceUrl } from "./source-url";

export async function askBackend(
  payload: AskPayload,
  signal: AbortSignal,
): Promise<AskResponse> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 240_000);
  try {
    const response = await fetch(`${API_BASE_URL}/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.any([signal, timeout.signal]),
      cache: "no-store",
    });
    if (response.status === 422)
      throw new AskError(
        "The backend rejected this message. Use 1–4,000 characters and shorten any follow-up context.",
      );
    if (response.status === 404)
      throw new AskError(
        "The /ask endpoint is unavailable. Check that this backend is running with LEGAL_SEARCH_ENABLED=true.",
      );
    if (!response.ok && response.status !== 503)
      throw new AskError(
        `The backend returned HTTP ${response.status}. Check the backend terminal, then try again.`,
      );
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new AskError(
        "The backend returned an unreadable response. Check the backend terminal.",
      );
    }
    const result = responseSchema.safeParse(body);
    if (
      !result.success ||
      (response.status === 503 && result.data.status !== "service_unavailable")
    ) {
      throw new AskError(
        "The backend response does not match the current /ask format. Check that this frontend and backend belong to the same project.",
      );
    }
    return result.data;
  } catch (error) {
    if (signal.aborted) throw error;
    if (timeout.signal.aborted)
      throw new AskError(
        "The backend took longer than four minutes. Check its terminal and try again when the local models have loaded.",
      );
    if (error instanceof AskError) throw error;
    throw new AskError(
      `Cannot reach the backend at ${API_BASE_URL}. Check that it is running and allows http://localhost:3000 in CORS_ORIGINS.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

export function lawChoices(body: AskResponse) {
  return body.clarification_options
    .flatMap((option) => {
      const id = z.uuid().safeParse(option.instrument_id);
      const title = option.instrument_title ?? option.canonical_title;
      return id.success && typeof title === "string" && title.trim()
        ? [{ id: id.data, title }]
        : [];
    })
    .filter(
      (choice, index, all) =>
        all.findIndex((row) => row.id === choice.id) === index,
    );
}
