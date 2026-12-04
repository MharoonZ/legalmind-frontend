import Link from "next/link";
import { Icon } from "@/components/platform/icons";
import { PublicFooter } from "@/components/platform/footer";
import { AnswerDemo, Audience } from "./home-interactive";

/** Laws a visitor can ask about today, as titled in the published library. */
const LIBRARY = [
  "The Punjab Consumer Protection Act 2005",
  "The Punjab Shops and Establishments Ordinance, 1969",
  "The Prisons Act, 1894",
  "The Punjab Bonded Labour System (Abolition) Act 1992",
  "The Provincial Employees’ Social Security Ordinance, 1965",
  "The Punjab Arms Ordinance, 1965",
  "The Punjab Prohibition of Child Labour at Brick Kilns Act 2016",
  "The Punjab Maintenance of Public Order Ordinance, 1960",
  "The Punjab Weights and Measures Ordinance, 1965",
  "The Industrial and Commercial Employment (Standing Orders) Ordinance, 1968",
  "The Punjab Vagrancy Ordinance, 1958",
  "The Reformatory Schools Act, 1897",
];
const METHOD = [
  ["Finds the passage", "Your question is matched against the published laws by meaning and by wording, so a misspelt Act or an everyday phrasing still lands on the right section."],
  ["Answers only from it", "The answer is written from those passages and nothing else. If the law you need is not in the library, LegalMind says so instead of guessing."],
  ["Checks every quotation", "Each quoted line is located again in the source text and tied to its section and page. A quotation that cannot be found is removed before you see it."],
];
const JOURNEY = [
  ["Ask", "Describe your situation in plain language. The answer quotes the statute and links to the page it came from, so you can read the law yourself.", "/ask", "Open the assistant"],
  ["Hire", "Compare verified Wakeels by specialization, experience, fees and client ratings, then send a hiring request with your requirements.", "/wakeels", "Browse Wakeels"],
  ["Agree", "Settle the scope and fee for each case. Review, revise and sign agreements, with every version and signature kept on record.", "/register", "Create an account"],
  ["Track", "Follow each case in its own space: status, hearing dates, documents, payments and a discussion thread with your Wakeel.", "/register", "Get started"],
];
const PRINCIPLES = [
  ["Information, not advice", "Answers are legal information drawn from published law. A Wakeel advises on your circumstances."],
  ["Verified professionals only", "A Wakeel appears in the directory after an administrator has reviewed their bar registration."],
  ["Your documents stay yours", "Files are visible only to the participants of a case, and every download is permission-checked."],
  ["Nothing happens off the record", "Status changes, fee decisions, agreement versions and signatures are kept in the history."],
];

export default function Home() {
  return (
    <>
      <main id="main" className="lm-home hm">
        <section className="hm-hero">
          <div className="lm-home-wrap hm-hero-grid">
            <div className="hm-hero-copy">
              <p className="hm-kicker">
                <span>§</span> Legal help for Pakistan
              </p>
              <h1>
                The law, quoted <em>to the page.</em>
              </h1>
              <p className="hm-lede">
                Ask a legal question in your own words. LegalMind answers from
                the statute itself and shows you the section and page, so you
                can check it. When you need someone to act, hire a verified
                Wakeel and run the matter in one place.
              </p>
              <div className="hm-actions">
                <Link className="lm-button large hm-primary" href="/ask">
                  Ask a legal question
                  <Icon name="arrowRight" size={17} />
                </Link>
                <Link className="hm-link" href="/wakeels">
                  Find a Wakeel <Icon name="arrowRight" size={15} />
                </Link>
              </div>
              <p className="hm-note">Free to try. No account needed for the assistant.</p>
            </div>
            <AnswerDemo />
          </div>
          <div className="hm-shelf" aria-label="Laws in the library">
            <span className="hm-shelf-label">In the library</span>
            <div className="hm-shelf-track">
              <ul>
                {[...LIBRARY, ...LIBRARY].map((title, index) => (
                  <li key={index} aria-hidden={index >= LIBRARY.length || undefined}>
                    {title}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="hm-section" aria-labelledby="hm-method">
          <div className="lm-home-wrap">
            <header className="hm-head hm-reveal">
              <p className="hm-kicker">Why you can check the answer</p>
              <h2 id="hm-method">An answer is only as good as the text behind it.</h2>
            </header>
            <ol className="hm-method">
              {METHOD.map(([title, text], index) => (
                <li className="hm-reveal" key={title} style={{ ["--i" as string]: index }}>
                  <span className="hm-num">{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="hm-section hm-journey-section" id="how-it-works" aria-labelledby="hm-journey">
          <div className="lm-home-wrap hm-journey">
            <header className="hm-head hm-sticky">
              <p className="hm-kicker">How it works</p>
              <h2 id="hm-journey">From a first question to a finished matter.</h2>
              <p>
                Use only the parts you need. The assistant is open to
                everyone; the workspace begins when a Wakeel accepts your
                hiring request.
              </p>
            </header>
            <ol className="hm-steps">
              {JOURNEY.map(([title, text, href, link], index) => (
                <li className="hm-step" key={title}>
                  <span className="hm-step-n">0{index + 1}</span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                    <Link className="hm-link" href={href}>
                      {link} <Icon name="arrowRight" size={15} />
                    </Link>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="hm-section" aria-labelledby="hm-sides">
          <div className="lm-home-wrap">
            <header className="hm-head hm-reveal">
              <p className="hm-kicker">One workspace, two sides</p>
              <h2 id="hm-sides">Built for clients, and for the Wakeels they work with.</h2>
            </header>
            <Audience />
          </div>
        </section>

        <section className="hm-ink" aria-labelledby="hm-principles">
          <div className="lm-home-wrap">
            <header className="hm-head hm-reveal">
              <p className="hm-kicker">What we hold ourselves to</p>
              <h2 id="hm-principles">Careful with your information, and clear about limits.</h2>
            </header>
            <ul className="hm-principles">
              {PRINCIPLES.map(([title, text], index) => (
                <li className="hm-reveal" key={title} style={{ ["--i" as string]: index }}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="hm-close">
          <div className="lm-home-wrap hm-reveal">
            <h2>Start with your question.</h2>
            <p>
              Try the assistant now, or create a free account to save your
              research and work with a Wakeel.
            </p>
            <div className="hm-actions">
              <Link className="lm-button large hm-primary" href="/ask">
                Ask a legal question
                <Icon name="arrowRight" size={17} />
              </Link>
              <Link className="lm-button secondary large" href="/register">
                Create an account
              </Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
