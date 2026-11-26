"use client";
import Link from "next/link";
export default function Error({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="lm-container lm-empty">
      <h1>We couldn’t open this page.</h1>
      <p>Your saved work is still available. Try opening the page again.</p>
      <button className="lm-button" onClick={() => retry()}>
        Try again
      </button>{" "}
      <Link href="/">Return home</Link>
    </main>
  );
}
