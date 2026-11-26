import Link from "next/link";

export default function Home() {
  return (
    <main>
      <section className="lm-hero">
        <div className="lm-hero-copy">
          <p className="lm-kicker">Legal clarity. A way forward.</p>
          <h1>
            Understand your rights.
            <br />
            <em>Take the next step.</em>
          </h1>
          <p>
            Ask a legal question, explore the sources, and connect with a
            verified Wakeel when you need professional help.
          </p>
          <div className="lm-actions">
            <Link className="lm-button" href="/ask">
              Ask AI <span>↗</span>
            </Link>
            <Link className="lm-button secondary" href="/wakeels">
              Find a Wakeel
            </Link>
          </div>
          <p className="lm-note">
            Start a conversation with the assistant as a guest.
          </p>
        </div>
        <div className="lm-hero-panel">
          <span className="lm-seal">§</span>
          <h2>
            From a question
            <br />
            to an informed decision.
          </h2>
          <p>
            Explore legal information with references to the source text and PDF
            page.
          </p>
          <Link href="/ask">
            Explore LegalMind <span>→</span>
          </Link>
        </div>
      </section>
      <section className="lm-home-section">
        <div className="lm-page-heading">
          <p className="lm-kicker">Support at every step</p>
          <h2>Keep your legal work connected.</h2>
        </div>
        <div className="lm-grid">
          <article className="lm-card">
            <h3>Ask with context</h3>
            <p>
              Describe your situation, ask follow-up questions, and inspect the
              sources behind each supported answer.
            </p>
            <Link href="/ask">Open the assistant ↗</Link>
          </article>
          <article className="lm-card">
            <h3>Work with a Wakeel</h3>
            <p>
              Search verified professional profiles and start a private
              conversation about your requirements.
            </p>
            <Link href="/wakeels">Discover Wakeels ↗</Link>
          </article>
          <article className="lm-card">
            <h3>Agree on the details</h3>
            <p>
              Review the terms your Wakeel prepares, request revisions, sign the
              final version, and track the work.
            </p>
            <Link href="/register">Get started ↗</Link>
          </article>
        </div>
      </section>
      <section className="lm-home-cta">
        <h2>Your next step starts with a question.</h2>
        <Link className="lm-button" href="/ask">
          Ask LegalMind ↗
        </Link>
      </section>
      <footer className="lm-footer">
        <Link href="/">LegalMind</Link>
        <p>
          AI answers provide legal information. A qualified Wakeel can advise on
          your circumstances.
        </p>
        <Link href="/login">Log in</Link>
      </footer>
    </main>
  );
}
