import Link from "next/link";
import { Logo } from "./icons";

/** Footer for public pages. Server-rendered; no client code. */
export function PublicFooter() {
  return (
    <footer className="lm-footer">
      <div className="lm-home-wrap">
        <div className="lm-footer-grid">
          <div>
            <Link className="lm-brand" href="/">
              <Logo />
            </Link>
            <p>
              Legal information with cited sources, verified Wakeels, and one
              workspace for your cases and agreements.
            </p>
          </div>
          <nav aria-label="Product">
            <h3>Product</h3>
            <ul>
              <li>
                <Link href="/ask">AI legal assistant</Link>
              </li>
              <li>
                <Link href="/wakeels">Find a Wakeel</Link>
              </li>
              <li>
                <Link href="/#how-it-works">How it works</Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="Account">
            <h3>Account</h3>
            <ul>
              <li>
                <Link href="/login">Log in</Link>
              </li>
              <li>
                <Link href="/register">Create an account</Link>
              </li>
              <li>
                <Link href="/forgot-password">Reset password</Link>
              </li>
            </ul>
          </nav>
        </div>
        <div className="lm-footer-base">
          <span>© {new Date().getFullYear()} LegalMind</span>
          <span>
            AI answers are legal information, not legal advice. A qualified
            Wakeel can advise on your specific circumstances.
          </span>
        </div>
      </div>
    </footer>
  );
}
