// Mirrors app/schemas/ask.py on the backend's main branch.
export type Citation = {
  evidence_id: string;
  section: number;
  section_title: string;
  page: number;
  quote: string;
  law_name: string;
  jurisdiction: string;
  source_url: string;
};

export type AskResponse = {
  supported: true;
  answer: string;
  quote: string;
  section: number;
  page: number;
  evidence_id: string;
  citations?: Citation[];
} | {
  supported: false;
  answer: string;
  quote: null;
  section: null;
  page: null;
  evidence_id: null;
  citations?: [];
};

function isCitation(value: unknown): value is Citation {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return ["evidence_id", "section_title", "quote", "law_name", "jurisdiction", "source_url"]
    .every((field) => typeof item[field] === "string") &&
    Number.isInteger(item.section) && Number.isInteger(item.page);
}

function isAskResponse(value: unknown): value is AskResponse {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (typeof item.answer !== "string") return false;
  if (item.citations !== undefined) {
    if (!Array.isArray(item.citations) || !item.citations.every(isCitation)) return false;
    if (item.supported === false && item.citations.length !== 0) return false;
    if (item.supported === true) {
      const first = item.citations[0];
      if (!first || first.evidence_id !== item.evidence_id || first.quote !== item.quote ||
        first.section !== item.section || first.page !== item.page) return false;
    }
  }
  if (item.supported === false) {
    return [item.quote, item.section, item.page, item.evidence_id].every((field) => field === null);
  }
  return item.supported === true && typeof item.quote === "string" &&
    typeof item.section === "number" && Number.isInteger(item.section) &&
    typeof item.page === "number" && Number.isInteger(item.page) &&
    typeof item.evidence_id === "string";
}

export async function askQuestion(question: string): Promise<AskResponse> {
  const baseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
  const controller = new AbortController();
  // Allow the backend's 30-second model requests and two retries to finish.
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
        signal: controller.signal,
      });
    } catch {
      throw new Error(controller.signal.aborted
        ? "The request took too long. Please try again."
        : "Cannot reach LegalMind. Check that the backend is running and allows this frontend address, then try again.");
    }
    if (!response.ok) {
      if (response.status === 422) throw new Error("Your question was not accepted. Use 3–500 characters including letters or numbers and try again.");
      if (response.status === 503) throw new Error("LegalMind’s legal corpus or answering model is temporarily unavailable. Please try again shortly.");
      if (response.status === 429) throw new Error("Too many requests. Please wait a moment and try again.");
      throw new Error(`LegalMind could not answer right now (HTTP ${response.status}). Please try again.`);
    }
    let data: unknown;
    try { data = await response.json(); }
    catch { throw new Error("LegalMind returned an unreadable response. Please try again or contact the team."); }
    if (!isAskResponse(data)) throw new Error("LegalMind returned an incomplete or unexpected answer. Please try again or contact the team.");
    return data;
  } finally {
    clearTimeout(timeout);
  }
}
