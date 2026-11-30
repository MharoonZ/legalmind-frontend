import type { NextRequest } from "next/server";

/**
 * Legal PDFs can be far larger than the 6 MB the general platform proxy
 * buffers, so this one route streams the upload straight through to the
 * backend, which enforces the real size and page limits.
 */
const backend = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const MAX_BYTES = 110 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const length = Number(request.headers.get("content-length") || 0);
  if (!request.body || !length)
    return Response.json({ detail: "Choose a PDF file to upload." }, { status: 400 });
  if (length > MAX_BYTES)
    return Response.json({ detail: "The selected file exceeds the allowed size." }, { status: 413 });
  const headers = new Headers({ "content-length": String(length) });
  for (const key of ["content-type", "cookie", "origin", "x-legalmind-client"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  try {
    const upstream = await fetch(backend + "/platform/admin/corpus/uploads", {
      method: "POST",
      headers,
      body: request.body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(300_000),
      // Required by Node's fetch when the body is a stream.
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    const returned = new Headers({ "Cache-Control": "no-store" });
    for (const key of ["content-type", "retry-after"]) {
      const value = upstream.headers.get(key);
      if (value) returned.set(key, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: returned });
  } catch {
    return Response.json(
      { detail: "The service could not be reached. Please try again." },
      { status: 503 },
    );
  }
}
