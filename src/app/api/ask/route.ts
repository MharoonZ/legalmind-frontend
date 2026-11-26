import { boundedBody } from "@/lib/proxy-body";

export async function POST(request: Request) {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (process.env.BACKEND_API_KEY)
      headers["X-API-Key"] = process.env.BACKEND_API_KEY;
    const response = await fetch(
      (process.env.BACKEND_URL || "http://127.0.0.1:8000") + "/ask",
      {
        method: "POST",
        headers,
        body: await boundedBody(request, 1024 * 1024),
        cache: "no-store",
        signal: AbortSignal.timeout(90000),
      },
    );
    return new Response(response.body, {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof RangeError)
      return Response.json({ detail: "Request too large" }, { status: 413 });
    return Response.json(
      { detail: "The answer service could not be reached." },
      { status: 503 },
    );
  }
}
