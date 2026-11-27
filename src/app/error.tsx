"use client";
import Link from "next/link";
import { Icon } from "@/components/platform/icons";

/** Route-level boundary. Technical details are never shown to the visitor. */
export default function Error({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main id="main" className="lm-fallback" role="alert">
      <div>
        <span className="lm-empty-icon lm-reset-icon" style={{ color: "var(--danger)", background: "var(--danger-soft)" }}>
          <Icon name="alert" size={20} />
        </span>
        <h1>We couldn’t open this page</h1>
        <p>
          Something went wrong while loading it. Your saved work is not
          affected. Please try again.
        </p>
        <div className="lm-row">
          <button className="lm-button" onClick={() => retry()}>
            Try again
          </button>
          <Link className="lm-button secondary" href="/">
            Go to homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
