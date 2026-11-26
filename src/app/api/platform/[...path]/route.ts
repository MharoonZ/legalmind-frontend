import type { NextRequest } from "next/server";
import { boundedBody } from "@/lib/proxy-body";

const backend = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(
  /\/$/,
  "",
);
async function proxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  if (path.some((p) => !/^[a-zA-Z0-9_-]+$/.test(p)))
    return Response.json({ detail: "Invalid route" }, { status: 400 });
  try {
    const headers = new Headers();
    for (const key of [
      "content-type",
      "cookie",
      "origin",
      "x-legalmind-client",
    ]) {
      const value = request.headers.get(key);
      if (value) headers.set(key, value);
    }
    const upstream = await fetch(
      backend + "/platform/" + path.join("/") + request.nextUrl.search,
      {
        method: request.method,
        headers,
        body:
          request.method === "GET"
            ? undefined
            : await boundedBody(request, 6 * 1024 * 1024),
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(90000),
      },
    );
    const returned = new Headers({ "Cache-Control": "no-store" });
    for (const key of [
      "content-type",
      "content-disposition",
      "retry-after",
      "content-security-policy",
    ]) {
      const value = upstream.headers.get(key);
      if (value) returned.set(key, value);
    }
    for (const value of upstream.headers.getSetCookie())
      returned.append("set-cookie", value);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: returned,
    });
  } catch (error) {
    if (error instanceof RangeError)
      return Response.json({ detail: "Request too large" }, { status: 413 });
    return Response.json(
      { detail: "The service could not be reached. Please try again." },
      { status: 503 },
    );
  }
}
export const GET = proxy;
export const POST = proxy;
