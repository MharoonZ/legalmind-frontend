import Link from "next/link";
import { Icon, type IconName } from "@/components/platform/icons";
import { PublicFooter } from "@/components/platform/footer";

const STEPS: { title: string; text: string; href: string; link: string }[] = [
  {
    title: "Ask",
    text: "Describe your situation in plain language. Answers quote the statute and link to the source page, so you can read the law yourself.",
    href: "/ask",
    link: "Open the assistant",
  },
  {
    title: "Hire",
    text: "Compare verified Wakeels by specialization, experience, fees and client ratings, then send a hiring request with your requirements.",
    href: "/wakeels",
    link: "Browse Wakeels",
  },
  {
    title: "Agree",
    text: "Settle the scope and fee for each case, and review, revise and sign agreements with every version and signature kept on record.",
    href: "/register",
    link: "Create an account",
  },
  {
    title: "Track",
    text: "Follow each case in its own space: status, hearing dates, documents, payments and a discussion thread with your Wakeel.",
    href: "/register",
    link: "Get started",
  },
];
const CLIENT: [IconName, string, string][] = [
  ["handshake", "Hiring requests", "Explain what you need, your budget and how you prefer to communicate. The Wakeel accepts, declines or opens a discussion."],
  ["briefcase", "A separate file for every case", "Each matter has its own fee, discussion thread, documents, deadlines and history."],
  ["money", "Fees agreed in writing", "Fee proposals and counter-proposals are recorded. A payment counts only once your Wakeel confirms receipt."],
  ["star", "Ratings after the work is done", "Rate a completed case, and the engagement as a whole when it ends."],
];
const WAKEEL: [IconName, string, string][] = [
  ["users", "A workspace per client", "General chat, cases, agreements, documents and a financial summary for each engagement."],
  ["scroll", "Multi-party agreements", "Draft for two or more parties, invite them by email, collect approvals and signatures on an exact version."],
  ["calendar", "Hearings and deadlines", "Dates from every case appear in one calendar and on your dashboard."],
  ["shield", "A verified public profile", "Your bar registration is reviewed by an administrator before your profile is listed."],
];
const TRUST: [IconName, string, string][] = [
  ["shield", "Verified Wakeels", "Only professionals whose bar registration has been reviewed appear in the directory."],
  ["lock", "Private documents", "Files are visible only to the participants of a case or workspace, and every download is permission-checked."],
  ["activity", "A record of what happened", "Status changes, fee decisions, agreement versions and signatures are kept in the history."],
  ["scale", "Information, not advice", "AI answers are legal information drawn from published law. A Wakeel advises on your circumstances."],
];

function Features({ items }: { items: [IconName, string, string][] }) {
  return (
    <ul className="lm-feature-list">
      {items.map(([icon, title, text]) => (
        <li key={title}>
          <span>
            <Icon name={icon} size={17} />
          </span>
          <div>
            <strong>{title}</strong>
            <small>{text}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <>
      <main id="main" className="lm-home">
        <section className="lm-hero">
          <div className="lm-home-wrap lm-hero-grid">
            <div className="lm-hero-copy lm-stagger">
              <p className="lm-eyebrow">Legal help for Pakistan</p>
              <h1>
                Know where you stand. <em>Then act on it.</em>
              </h1>
              <p className="lm-hero-lede">
                Ask a legal question and read the answer alongside the law it
                comes from. When you need representation, hire a verified
                Wakeel and manage your cases and agreements in one workspace.
              </p>
              <div className="lm-hero-actions">
                <Link className="lm-button large" href="/ask">
                  Ask a legal question
                  <Icon name="arrowRight" size={17} />
                </Link>
                <Link className="lm-button secondary large" href="/wakeels">
                  Find a Wakeel
                </Link>
              </div>
              <p className="lm-hero-note">
                <Icon name="info" size={15} />
                No account is needed to try the assistant.
              </p>
              <ul className="lm-hero-points">
                <li>
                  <Icon name="check" size={15} /> Answers cite their source
                </li>
                <li>
                  <Icon name="check" size={15} /> Verified professionals
                </li>
                <li>
                  <Icon name="check" size={15} /> Cases and agreements together
                </li>
              </ul>
            </div>

            <div className="lm-preview lm-rise-in" aria-hidden="true">
              <span className="lm-preview-label">
                <Icon name="sparkle" size={14} /> AI legal assistant
              </span>
              <div className="lm-card lm-preview-answer">
                <p className="lm-preview-q">
                  Can my landlord end the tenancy without notice?
                </p>
                <p className="lm-preview-a">
                  The answer explains what the applicable law provides and
                  quotes the provision it relies on, so you can check it.
                </p>
                <div className="lm-preview-cite">
                  <Icon name="book" size={15} />
                  <span>
                    <strong>Cited provision</strong>
                    Section and page reference, with a link to the source
                    document.
                  </span>
                </div>
              </div>
              <span className="lm-preview-label">
                <Icon name="briefcase" size={14} /> Your workspace
              </span>
              <div className="lm-card">
                <div className="lm-preview-case">
                  <div className="lm-row between nowrap">
                    <h3 className="lm-truncate">Tenancy dispute</h3>
                    <span className="lm-badge" data-tone="info">
                      In progress
                    </span>
                  </div>
                  <div className="lm-preview-meta">
                    <span>
                      Fee <strong>Agreed</strong>
                    </span>
                    <span>
                      Payment <strong>Confirmed</strong>
                    </span>
                    <span>
                      Next date <strong>Hearing</strong>
                    </span>
                  </div>
                </div>
                <div className="lm-preview-row" style={{ borderTop: "1px solid var(--border)" }}>
                  <span>
                    <Icon name="scroll" size={16} />
                    <span className="lm-truncate">Legal service agreement</span>
                  </span>
                  <span className="lm-badge" data-tone="success">
                    Fully signed
                  </span>
                </div>
                <div className="lm-preview-row">
                  <span>
                    <Icon name="file" size={16} />
                    <span className="lm-truncate">Notice to vacate.pdf</span>
                  </span>
                  <span className="lm-badge plain">Evidence</span>
                </div>
              </div>
              <span className="lm-preview-caption">
                Illustration of the product interface
              </span>
            </div>
          </div>
        </section>

        <section className="lm-home-section tinted" id="how-it-works">
          <div className="lm-home-wrap">
            <div className="lm-home-head">
              <p className="lm-eyebrow">How it works</p>
              <h2>From a first question to a finished matter.</h2>
              <p>
                Use only the parts you need. The assistant is open to
                everyone; the workspace begins when a Wakeel accepts your
                hiring request.
              </p>
            </div>
            <ol className="lm-steps-grid">
              {STEPS.map((step) => (
                <li className="lm-how" key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                  <Link href={step.href}>
                    {step.link} <Icon name="arrowRight" size={14} />
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lm-home-section tinted">
          <div className="lm-home-wrap">
            <div className="lm-home-head">
              <p className="lm-eyebrow">One workspace, two sides</p>
              <h2>Built for clients and for the Wakeels they work with.</h2>
            </div>
            <div className="lm-audience">
              <section>
                <p className="lm-eyebrow">For clients</p>
                <h3>Stay informed about your own matter.</h3>
                <p>
                  See what was agreed, what has been done and what happens
                  next, without chasing updates.
                </p>
                <Features items={CLIENT} />
              </section>
              <section>
                <p className="lm-eyebrow">For Wakeels</p>
                <h3>Keep every client and case in order.</h3>
                <p>
                  Requests, negotiations, paperwork and dates in one place
                  instead of scattered across calls and chats.
                </p>
                <Features items={WAKEEL} />
              </section>
            </div>
          </div>
        </section>

        <section className="lm-home-section">
          <div className="lm-home-wrap">
            <div className="lm-home-head">
              <p className="lm-eyebrow">Trust and safety</p>
              <h2>Careful with your information, and clear about limits.</h2>
            </div>
            <div className="lm-trust">
              {TRUST.map(([icon, title, text]) => (
                <div key={title}>
                  <Icon name={icon} size={22} />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lm-home-section" style={{ borderTop: 0, paddingTop: 0 }}>
          <div className="lm-home-wrap">
            <div className="lm-cta">
              <div>
                <h2>Start with your question.</h2>
                <p>
                  Try the assistant now, or create a free account to save
                  your research and work with a Wakeel.
                </p>
              </div>
              <div>
                <Link className="lm-button large" href="/ask">
                  Ask a legal question
                </Link>
                <Link className="lm-button secondary large" href="/register">
                  Create an account
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
