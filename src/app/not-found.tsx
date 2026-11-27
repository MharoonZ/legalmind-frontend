import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found | LegalMind" };

export default function NotFound() {
  return (
    <main id="main" className="lm-fallback">
      <div>
        <span className="lm-fallback-code" aria-hidden="true">
          404
        </span>
        <h1>This page could not be found</h1>
        <p>
          The link may be incorrect, or the page may have been moved or
          removed.
        </p>
        <div className="lm-row">
          <Link className="lm-button" href="/">
            Go to homepage
          </Link>
          <Link className="lm-button secondary" href="/dashboard">
            Open dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
