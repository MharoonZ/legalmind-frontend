"use client";
/** Sign-in, registration and email-code password recovery. */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, errorMessage, type User } from "@/lib/platform";
import { useSession } from "./session";
import { Icon, Logo, type IconName } from "./icons";
import {
  Alert,
  Button,
  Field,
  Form,
  OtpInput,
  PasswordField,
  text,
} from "./ui";

const BENEFITS: [IconName, string, string][] = [
  [
    "book",
    "Answers you can check",
    "The assistant quotes the provision it relies on and links to the source.",
  ],
  [
    "shield",
    "Verified Wakeels",
    "Bar registrations are reviewed before a profile appears in the directory.",
  ],
  [
    "briefcase",
    "Cases and agreements in one place",
    "Fees, documents, dates and signatures are kept with the matter they belong to.",
  ],
];

function AuthLayout({
  children,
  aside,
}: {
  children: ReactNode;
  /** Brand panel beside the form on wide screens. */
  aside?: boolean;
}) {
  return (
    <div className={"lm-auth" + (aside ? "" : " single")}>
      <div className="lm-auth-main">
        <div className="lm-auth-top">
          <Link className="lm-brand" href="/" aria-label="LegalMind home">
            <Logo />
          </Link>
          <Link href="/">
            <Icon name="arrowLeft" size={15} /> Back to site
          </Link>
        </div>
        <main id="main" className="lm-auth-body">
          {children}
        </main>
      </div>
      {aside && (
        <aside className="lm-auth-aside" aria-label="About LegalMind">
          <blockquote>
            Understand your position, then work with someone qualified to act
            on it.
          </blockquote>
          <ul>
            {BENEFITS.map(([icon, title, body]) => (
              <li key={title}>
                <span>
                  <Icon name={icon} size={17} />
                </span>
                <div>
                  <strong>{title}</strong>
                  <small>{body}</small>
                </div>
              </li>
            ))}
          </ul>
          <p>
            AI answers are legal information, not legal advice. A qualified
            Wakeel can advise on your specific circumstances.
          </p>
        </aside>
      )}
    </div>
  );
}

export function AuthPage({ register = false }: { register?: boolean }) {
  const [role, setRole] = useState<"user" | "wakeel">("user");
  const { refresh } = useSession();
  const router = useRouter();
  return (
    <AuthLayout aside>
      <div className="lm-auth-card" key={register ? "register" : "login"}>
        <header>
          <h1>{register ? "Create your account" : "Welcome back"}</h1>
          <p>
            {register
              ? "Save your legal research and work with a verified Wakeel."
              : "Log in to continue with your cases, agreements and messages."}
          </p>
        </header>
        <Form
          block
          submit={register ? "Create account" : "Log in"}
          onSubmit={async (f) => {
            const body = register
              ? {
                  email: text(f, "email"),
                  password: String(f.get("password") || ""),
                  name: text(f, "name"),
                  role,
                  city: text(f, "city"),
                  bar_number: text(f, "bar_number"),
                  specialization: text(f, "specialization"),
                  experience: Number(text(f, "experience") || 0),
                }
              : {
                  email: text(f, "email"),
                  password: String(f.get("password") || ""),
                };
            await api<User>(register ? "/auth/register" : "/auth/login", body);
            await refresh();
            const next = new URLSearchParams(window.location.search).get(
              "next",
            );
            router.replace(
              next && /^\/(?!\/)/.test(next) && !next.includes("\\")
                ? next
                : "/dashboard",
            );
          }}
        >
          {register && (
            <>
              <Field
                name="name"
                label="Full name"
                minLength={2}
                maxLength={120}
                autoComplete="name"
              />
              <fieldset
                className="lm-field"
                style={{ border: 0, padding: 0, margin: 0 }}
              >
                <legend style={{ padding: 0, marginBottom: 6 }}>
                  Account type
                </legend>
                <div className="lm-choice-grid">
                  <label className="lm-choice">
                    <input
                      type="radio"
                      name="account_type"
                      checked={role === "user"}
                      onChange={() => setRole("user")}
                    />
                    Client
                    <small>I need legal help</small>
                  </label>
                  <label className="lm-choice">
                    <input
                      type="radio"
                      name="account_type"
                      checked={role === "wakeel"}
                      onChange={() => setRole("wakeel")}
                    />
                    Wakeel
                    <small>I am a lawyer</small>
                  </label>
                </div>
              </fieldset>
            </>
          )}
          <Field
            name="email"
            label="Email address"
            type="email"
            maxLength={254}
            autoComplete="email"
            placeholder="you@example.com"
          />
          {register ? (
            <PasswordField
              name="password"
              label="Password"
              autoComplete="new-password"
              strength
              minLength={6}
              hint="At least 6 characters. Avoid common passwords."
            />
          ) : (
            <div className="lm-auth-password">
              <PasswordField
                name="password"
                label="Password"
                autoComplete="current-password"
              />
              <Link href="/forgot-password">Forgot password?</Link>
            </div>
          )}
          {register && (
            <Field
              name="city"
              label="City"
              required={role === "wakeel"}
              maxLength={120}
              autoComplete="address-level2"
            />
          )}
          {register && role === "wakeel" && (
            <div className="lm-auth-wakeel">
              <Field
                name="bar_number"
                label="Bar registration number"
                maxLength={120}
              />
              <Field
                name="specialization"
                label="Specialization"
                maxLength={160}
                placeholder="e.g. Family law, property disputes"
              />
              <Field
                name="experience"
                label="Years of experience"
                type="number"
                min={0}
                max={70}
              />
              <p>
                <Icon name="info" size={15} />
                Your profile becomes public after an administrator verifies
                your bar registration.
              </p>
            </div>
          )}
        </Form>
        <p className="lm-auth-alt">
          {register ? "Already have an account? " : "New to LegalMind? "}
          <Link href={register ? "/login" : "/register"}>
            {register ? "Log in" : "Create an account"}
          </Link>
        </p>
        {register && (
          <p className="lm-auth-legal">
            LegalMind provides legal information and connects you with
            independent Wakeels. It does not replace professional legal
            advice.
          </p>
        )}
      </div>
    </AuthLayout>
  );
}

/* ------------------------------------------------------- password recovery */
type Challenge = {
  message: string;
  challenge_id: string;
  expires_in: number;
  resend_after: number;
  max_attempts: number;
};
type Stage = "email" | "code" | "password" | "done";

function mask(email: string) {
  const [name, domain = ""] = email.split("@");
  return (
    name.charAt(0) +
    "•".repeat(Math.max(3, Math.min(6, name.length - 1))) +
    "@" +
    domain
  );
}
function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
  );
}

export function ResetPage({ forgot = false }: { forgot?: boolean }) {
  const [stage, setStage] = useState<Stage>(forgot ? "email" : "password");
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState("");
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  // Absolute deadlines survive tab throttling better than decrementing counters.
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [shake, setShake] = useState(false);
  const [locked, setLocked] = useState(false);
  // Remounting the input after a failed attempt returns focus to the first digit.
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<"" | "verify" | "resend">("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const working = useRef(false);

  // Operator-issued links (/reset-password#token=…) open the new-password step directly.
  useEffect(() => {
    if (forgot) return;
    const read = () => {
      const supplied = new URLSearchParams(window.location.hash.slice(1)).get(
        "token",
      );
      if (supplied) {
        setToken(supplied);
        history.replaceState(null, "", "/reset-password");
      } else setStage("email");
    };
    read();
  }, [forgot]);
  useEffect(() => {
    if (stage !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [stage]);

  const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const cooldown = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expired = stage === "code" && remaining === 0;

  function accept(result: Challenge, address: string) {
    const stamp = Date.now();
    setEmail(address);
    setChallenge(result.challenge_id);
    setExpiresAt(stamp + result.expires_in * 1000);
    setResendAt(stamp + result.resend_after * 1000);
    setNow(stamp);
    setNotice(result.message);
    setCode("");
    setCodeError("");
    setLocked(false);
    setStage("code");
  }
  async function verify() {
    if (working.current || code.length !== 6 || expired) return;
    working.current = true;
    setBusy("verify");
    setCodeError("");
    setShake(false);
    try {
      const result = await api<{ token: string }>("/auth/verify-otp", {
        email,
        challenge_id: challenge,
        otp: code,
      });
      setToken(result.token);
      setNotice("");
      setSessionExpired(false);
      setStage("password");
    } catch (error) {
      let message = errorMessage(error);
      if (error instanceof ApiError) {
        const left = error.data.attempts_remaining;
        if (error.code === "otp_incorrect" && typeof left === "number")
          message += ` ${left} attempt${left === 1 ? "" : "s"} remaining.`;
        if (["otp_locked", "otp_invalid", "otp_expired"].includes(error.code))
          setLocked(true);
        if (error.code === "otp_expired") setExpiresAt(0);
      }
      setCodeError(message);
      setCode("");
      setShake(true);
      setAttempt((count) => count + 1);
    } finally {
      working.current = false;
      setBusy("");
    }
  }
  async function resend() {
    if (working.current || cooldown > 0) return;
    working.current = true;
    setBusy("resend");
    setCodeError("");
    try {
      accept(
        await api<Challenge>("/auth/resend-otp", {
          email,
          challenge_id: challenge,
        }),
        email,
      );
      setNotice("A new verification code has been sent. Earlier codes no longer work.");
    } catch (error) {
      setCodeError(errorMessage(error));
    } finally {
      working.current = false;
      setBusy("");
    }
  }
  function restart() {
    setStage("email");
    setNotice("");
    setToken("");
    setCode("");
    setCodeError("");
    setSessionExpired(false);
  }

  const index = { email: 0, code: 1, password: 2, done: 3 }[stage];
  return (
    <AuthLayout>
      <div className="lm-auth-card boxed">
        {stage !== "done" && (
          <div
            className="lm-reset-progress"
            role="img"
            aria-label={`Step ${index + 1} of 3`}
          >
            {[0, 1, 2].map((step) => (
              <i key={step} data-on={step <= index} />
            ))}
          </div>
        )}

        {stage === "email" && (
          <div className="lm-reset-step" key="email">
            <span className="lm-reset-icon">
              <Icon name="lock" size={20} />
            </span>
            <header>
              <h1>Forgot Password?</h1>
              <p>
                Enter your registered email address to receive a verification
                code.
              </p>
            </header>
            <Form
              block
              submit="Send Verification Code"
              onSubmit={async (f) => {
                const address = text(f, "email").toLowerCase();
                accept(
                  await api<Challenge>("/auth/forgot-password", {
                    email: address,
                  }),
                  address,
                );
              }}
            >
              <Field
                name="email"
                label="Email address"
                type="email"
                value={email}
                maxLength={254}
                autoComplete="email"
                placeholder="you@example.com"
              />
            </Form>
            <Link className="lm-reset-back" href="/login">
              <Icon name="arrowLeft" size={15} /> Back to Login
            </Link>
          </div>
        )}

        {stage === "code" && (
          <div className="lm-reset-step" key="code">
            <span className="lm-reset-icon">
              <Icon name="mail" size={20} />
            </span>
            <header>
              <h1>Enter verification code</h1>
              <p>
                Enter the 6-digit code sent to{" "}
                <span className="lm-reset-email">{mask(email)}</span>.
              </p>
            </header>
            {notice && <Alert tone="info">{notice}</Alert>}
            <form
              className="lm-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void verify();
              }}
            >
              <OtpInput
                key={challenge + ":" + attempt}
                value={code}
                invalid={shake}
                disabled={busy === "verify" || expired || locked}
                onChange={(value) => {
                  setCode(value);
                  setShake(false);
                }}
              />
              <p
                className="lm-reset-timer"
                data-expired={expired}
                role={expired ? "alert" : undefined}
              >
                {expired ? (
                  <>
                    <Icon name="alert" size={15} />
                    Your code has expired. Request a new one.
                  </>
                ) : (
                  <>
                    <Icon name="clock" size={15} />
                    Code expires in <strong>{clock(remaining)}</strong>
                  </>
                )}
              </p>
              {codeError && <Alert tone="danger">{codeError}</Alert>}
              <Button
                type="submit"
                block
                size="large"
                busy={busy === "verify"}
                disabled={code.length !== 6 || expired || locked}
              >
                Verify
              </Button>
            </form>
            <div className="lm-reset-links">
              <button
                type="button"
                className="lm-link"
                disabled={cooldown > 0 || busy !== ""}
                onClick={() => void resend()}
              >
                {busy === "resend"
                  ? "Sending…"
                  : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : "Resend Code"}
              </button>
              <button type="button" className="lm-link" onClick={restart}>
                Change Email
              </button>
            </div>
            <p className="lm-auth-legal">
              Never share this code. LegalMind staff will not ask for it.
            </p>
          </div>
        )}

        {stage === "password" && (
          <div className="lm-reset-step" key="password">
            <span className="lm-reset-icon">
              <Icon name="shield" size={20} />
            </span>
            <header>
              <h1>Create New Password</h1>
              <p>
                Choose a password you have not used before on this account.
              </p>
            </header>
            <Form
              block
              submit="Save New Password"
              onSubmit={async (f) => {
                const password = String(f.get("password") || "");
                const confirmation = String(f.get("confirm_password") || "");
                if (!password.trim())
                  throw new ApiError("Please enter a new password.", 422, {
                    password: "This field is required.",
                  });
                if (password.length < 6)
                  throw new ApiError(
                    "Please check the highlighted fields.",
                    422,
                    { password: "Use at least 6 characters." },
                  );
                if (password !== confirmation)
                  throw new ApiError("The passwords do not match.", 422, {
                    confirm_password: "The passwords do not match.",
                  });
                if (!token)
                  throw new Error(
                    "Request and verify a code before choosing a new password.",
                  );
                try {
                  await api("/auth/reset", { token, password });
                } catch (error) {
                  // An expired or used reset session cannot be retried with the same token.
                  if (error instanceof ApiError && error.status === 400)
                    setSessionExpired(true);
                  throw error;
                }
                setToken("");
                setStage("done");
              }}
            >
              <PasswordField
                name="password"
                label="New Password"
                autoComplete="new-password"
                strength
                minLength={6}
                hint="At least 6 characters. Avoid common passwords."
              />
              <PasswordField
                name="confirm_password"
                label="Confirm New Password"
                autoComplete="new-password"
              />
            </Form>
            {sessionExpired && (
              <Button variant="secondary" block icon="refresh" onClick={restart}>
                Start again
              </Button>
            )}
            <Link className="lm-reset-back" href="/login">
              <Icon name="arrowLeft" size={15} /> Back to Login
            </Link>
          </div>
        )}

        {stage === "done" && (
          <div
            className="lm-reset-step"
            key="done"
            role="status"
            style={{ alignItems: "center", textAlign: "center" }}
          >
            <span className="lm-reset-icon" data-tone="success">
              <Icon name="check" size={26} />
            </span>
            <header>
              <h1>Password Reset Successful</h1>
              <p>
                Your password has been updated successfully. You can now log
                in using your new password.
              </p>
            </header>
            <p className="lm-small lm-subtle">
              For your security, all devices were signed out. A confirmation
              email will be sent to your address.
            </p>
            <Button href="/login" size="large" block>
              Back to Login
            </Button>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
