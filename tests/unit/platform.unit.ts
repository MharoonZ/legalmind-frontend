// Unit tests for the small pure helpers in src/lib/platform.ts.
// Run with:  npm run test:unit   (no browser and no server are started)
import { expect, test } from "@playwright/test";
import { anySignal, guestAskError, requestTimeout, safeNext } from "../../src/lib/platform";

const ORIGIN = "https://legalmind.example";

test("safeNext keeps same-site paths", () => {
  expect(safeNext("/cases", ORIGIN)).toBe("/cases");
  expect(safeNext("/ask/123?x=1#top", ORIGIN)).toBe("/ask/123?x=1#top");
});

test("safeNext refuses anything that leaves the site", () => {
  for (const next of [
    null,
    "",
    "cases",
    "https://evil.example/",
    "//evil.example/",
    "/\t/evil.example/phish",
    "/\n/evil.example",
    "/\\evil.example",
    "/\\/evil.example",
  ])
    expect(safeNext(next, ORIGIN), JSON.stringify(next)).toBe("/dashboard");
});

test("an answer gets the long timeout, ordinary calls the short one", () => {
  expect(requestTimeout("/chats/abc/ask")).toBe(85_000);
  expect(requestTimeout("/admin/corpus/laws")).toBe(85_000);
  expect(requestTimeout("/chats")).toBe(30_000);
  expect(requestTimeout("/chats/abc")).toBe(30_000);
  expect(requestTimeout("/cases/1/documents", true)).toBe(120_000);
});

test("guestAskError always returns a sentence", () => {
  expect(guestAskError(400, "Ask about one law.")).toBe("Ask about one law.");
  expect(
    guestAskError(422, [{ msg: "Value error, Question must contain letters or numbers" }]),
  ).toBe("Question must contain letters or numbers.");
  expect(guestAskError(502, undefined)).toBe("Unable to get an answer. Please retry.");
  expect(guestAskError(500, "Internal server error")).toBe("Unable to get an answer. Please retry.");
  expect(guestAskError(429, null)).toContain("Too many attempts");
});

test("anySignal aborts when either input aborts, with and without AbortSignal.any", () => {
  const holder = AbortSignal as unknown as { any: unknown };
  const native = holder.any;
  for (const mode of ["native", "fallback"]) {
    if (mode === "fallback") holder.any = undefined;
    try {
      const first = new AbortController();
      const second = new AbortController();
      const joined = anySignal([first.signal, second.signal]);
      expect(joined.aborted, mode).toBe(false);
      second.abort(new Error("stop"));
      expect(joined.aborted, mode).toBe(true);
      const already = new AbortController();
      already.abort();
      expect(anySignal([already.signal, first.signal]).aborted, mode).toBe(true);
    } finally {
      holder.any = native;
    }
  }
});
