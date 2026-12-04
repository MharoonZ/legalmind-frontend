"use client";
/** The two interactive pieces of the homepage: the answer demonstration and the audience switch. */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Icon } from "@/components/platform/icons";

/**
 * Real provisions from the published library, quoted as printed.
 * `answer` is split so the quoted words can be marked as they are written.
 */
const EXAMPLES = [
  {
    topic: "Shopping",
    question: "A shop refused to give me a receipt. Do they have to?",
    answer: [
      "Yes. Every manufacturer or trader who sells goods ",
      "shall issue to the purchaser a receipt",
      " showing the date of sale, a description of the goods, their quantity and price, and the seller's name and address.",
    ],
    law: "The Punjab Consumer Protection Act 2005",
    section: "Section 19",
    heading: "Receipt to be issued to the purchaser",
    page: 7,
    quote:
      "Every manufacturer or trader who sells any goods shall issue to the purchaser a receipt showing (a) the date of sale; (b) description of goods sold; (c) the quantity and price of the goods; and (d) the name and address of the seller.",
  },
  {
    topic: "Work",
    question: "Can a brick kiln owner put a child to work there?",
    answer: [
      "No. Whatever any other law provides, an occupier ",
      "shall not employ, engage or permit a child to work at the brick kiln",
      ".",
    ],
    law: "The Punjab Prohibition of Child Labour at Brick Kilns Act 2016",
    section: "Section 5",
    heading: "Prohibition of employment",
    page: 4,
    quote:
      "Notwithstanding the provisions of any other law, an occupier shall not employ, engage or permit a child to work at the brick kiln.",
  },
  {
    topic: "Services",
    question: "A repair service damaged my property. Who is responsible?",
    answer: [
      "The provider is. A provider of services ",
      "shall be liable to a consumer for damages proximately caused by the provision of services",
      " that have caused damage.",
    ],
    law: "The Punjab Consumer Protection Act 2005",
    section: "Section 13",
    heading: "Liability for faulty or defective services",
    page: 6,
    quote:
      "A provider of services shall be liable to a consumer for damages proximately caused by the provision of services that have caused damage.",
  },
] as const;

const TYPE_MS = 26;
const WRITE_MS = 16;
const HOLD_MS = 6500;

const reducedQuery = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(reducedQuery);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(reducedQuery).matches,
    () => true,
  );
}

/** A question is typed, the answer is written, and the provision it quotes is shown with its page. */
export function AnswerDemo() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  // Characters shown so far: the question first, then the answer.
  const [typed, setTyped] = useState(0);
  const paused = useRef(false);
  const example = EXAMPLES[index];
  const answer = example.answer.join("");
  const total = example.question.length + answer.length;
  const shown = reduced ? total : typed;
  const done = shown >= total;

  useEffect(() => {
    if (reduced) return;
    const typingQuestion = typed < example.question.length;
    const delay = done
      ? HOLD_MS
      : typed === example.question.length
        ? 520
        : typingQuestion
          ? TYPE_MS
          : WRITE_MS;
    const timer = window.setTimeout(() => {
      if (paused.current && done) {
        setTyped((value) => value + 1); // re-arm the hold while the reader is still on it
        return;
      }
      if (done) {
        setIndex((value) => (value + 1) % EXAMPLES.length);
        setTyped(0);
      } else
        setTyped((value) => Math.min(total, value + (typingQuestion ? 1 : 3)));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [typed, done, total, reduced, example.question.length]);

  const choose = (next: number) => {
    setIndex(next);
    setTyped(0);
  };
  const question = example.question.slice(0, shown);
  const written = Math.max(0, shown - example.question.length);
  const starts = [
    0,
    example.answer[0].length,
    example.answer[0].length + example.answer[1].length,
  ];
  const parts = example.answer.map((part, position) =>
    part.slice(0, Math.max(0, written - starts[position])),
  );
  const writing = shown > example.question.length;

  return (
    <div
      className="hm-demo"
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
    >
      <div className="hm-demo-card">
        <div
          className="hm-demo-tabs"
          role="tablist"
          aria-label="Example questions"
        >
          {EXAMPLES.map((item, position) => (
            <button
              key={item.topic}
              role="tab"
              aria-selected={position === index}
              onClick={() => choose(position)}
            >
              {item.topic}
            </button>
          ))}
          <span className="hm-demo-live">
            <i /> Example from the library
          </span>
        </div>
        <div
          className="hm-demo-body"
          role="tabpanel"
          aria-label={example.question}
        >
          <p className="hm-demo-q">
            <span className="hm-demo-who">You asked</span>
            <span>
              {question}
              {!writing && !done && (
                <i className="hm-caret" aria-hidden="true" />
              )}
            </span>
          </p>
          <div className="hm-demo-a" data-on={writing || undefined}>
            <span className="hm-demo-who">LegalMind</span>
            <p>
              {parts[0]}
              {parts[1] && <mark>{parts[1]}</mark>}
              {parts[2]}
              {done && <sup>1</sup>}
              {writing && !done && (
                <i className="hm-caret" aria-hidden="true" />
              )}
            </p>
          </div>
          <figure
            className="hm-cite"
            data-on={done || undefined}
            key={example.section + index}
          >
            <figcaption>
              <span className="hm-cite-mark">1</span>
              <span>
                <strong>
                  {example.section} · {example.heading}
                </strong>
                <small>
                  {example.law} · page {example.page}
                </small>
              </span>
            </figcaption>
            <blockquote>{example.quote}</blockquote>
            <span className="hm-cite-check">
              <Icon name="checkCircle" size={14} /> Quotation matched against
              the source page
            </span>
          </figure>
        </div>
      </div>
    </div>
  );
}

const SIDES = {
  client: {
    label: "I need legal help",
    title: "Stay informed about your own matter.",
    text: "See what was agreed, what has been done and what happens next, without chasing updates.",
    href: "/wakeels",
    link: "Find a Wakeel",
    points: [
      [
        "Hiring requests",
        "Explain what you need, your budget and how you prefer to communicate. The Wakeel accepts, declines or opens a discussion.",
      ],
      [
        "A separate file for every case",
        "Each matter has its own fee, discussion thread, documents, deadlines and history.",
      ],
      [
        "Fees agreed in writing",
        "Proposals and counter-proposals are recorded. A payment counts only once your Wakeel confirms receipt.",
      ],
      [
        "Ratings after the work is done",
        "Rate a completed case, and the engagement as a whole when it ends.",
      ],
    ],
  },
  wakeel: {
    label: "I am a Wakeel",
    title: "Keep every client and case in order.",
    text: "Requests, negotiations, paperwork and dates in one place instead of scattered across calls and chats.",
    href: "/register",
    link: "Create a professional account",
    points: [
      [
        "A workspace per client",
        "General chat, cases, agreements, documents and a financial summary for each engagement.",
      ],
      [
        "Multi-party agreements",
        "Draft for two or more parties, invite them by email, and collect approvals and signatures on an exact version.",
      ],
      [
        "Hearings and deadlines",
        "Dates from every case appear in one calendar and on your dashboard.",
      ],
      [
        "A verified public profile",
        "Your bar registration is reviewed by an administrator before your profile is listed.",
      ],
    ],
  },
} as const;

/** One list at a time, so each reader sees the half of the product that concerns them. */
export function Audience() {
  const [side, setSide] = useState<keyof typeof SIDES>("client");
  const current = SIDES[side];
  return (
    <div className="hm-sides">
      <div className="hm-switch" role="tablist" aria-label="Who are you?">
        {(Object.keys(SIDES) as (keyof typeof SIDES)[]).map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={side === key}
            onClick={() => setSide(key)}
          >
            {SIDES[key].label}
          </button>
        ))}
      </div>
      <div className="hm-side" role="tabpanel" key={side}>
        <div className="hm-side-lead">
          <h3>{current.title}</h3>
          <p>{current.text}</p>
          <Link className="hm-link" href={current.href}>
            {current.link} <Icon name="arrowRight" size={15} />
          </Link>
        </div>
        <dl>
          {current.points.map(([title, text], position) => (
            <div key={title} style={{ animationDelay: `${position * 60}ms` }}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
