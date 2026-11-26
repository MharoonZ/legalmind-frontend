"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type User } from "@/lib/platform";
import { useSession } from "./session";
import { Field, Form, text } from "./ui";

export function AuthPage({ register = false }: { register?: boolean }) {
  const [role, setRole] = useState("user");
  const { refresh } = useSession();
  const router = useRouter();
  return (
    <section className="lm-auth">
      <p className="lm-kicker">Your LegalMind account</p>
      <h1>{register ? "A place to move forward." : "Welcome back."}</h1>
      <p>
        {register
          ? "Save your legal research and work with a verified Wakeel."
          : "Continue your conversations and manage your legal work."}
      </p>
      <Form
        submit={register ? "Create account" : "Log in"}
        onSubmit={async (f) => {
          const body = register
            ? {
                email: text(f, "email"),
                password: text(f, "password"),
                name: text(f, "name"),
                role,
                city: text(f, "city"),
                bar_number: text(f, "bar_number"),
                specialization: text(f, "specialization"),
                experience: Number(text(f, "experience") || 0),
              }
            : { email: text(f, "email"), password: text(f, "password") };
          await api<User>(register ? "/auth/register" : "/auth/login", body);
          await refresh();
          const next = new URLSearchParams(window.location.search).get("next");
          router.replace(
            next && /^\/(?!\/)/.test(next) && !next.includes("\\")
              ? next
              : "/dashboard",
          );
        }}
      >
        {register && (
          <>
            <Field name="name" label="Full name" />
            <label className="lm-field">
              Account type
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="user">I need legal help</option>
                <option value="wakeel">I am a Wakeel</option>
              </select>
            </label>
            <Field name="city" label="City" required={role === "wakeel"} />
          </>
        )}
        <Field name="email" label="Email address" type="email" />
        <label className="lm-field">
          Password
          <input
            name="password"
            type="password"
            aria-label="Password"
            autoComplete={register ? "new-password" : "current-password"}
            required
            minLength={register ? 6 : 1}
            maxLength={128}
          />
          {register && <small>Use at least 6 characters.</small>}
        </label>
        {register && role === "wakeel" && (
          <>
            <Field name="bar_number" label="Bar registration number" />
            <Field name="specialization" label="Specialization" />
            <Field
              name="experience"
              label="Years of experience"
              type="number"
            />
            <p>Your profile becomes public after administrator verification.</p>
          </>
        )}
      </Form>
      <p>
        {register ? "Already registered? " : "New to LegalMind? "}
        <Link href={register ? "/login" : "/register"}>
          {register ? "Log in" : "Create an account"}
        </Link>
      </p>
      {!register && <Link href="/forgot-password">Forgot your password?</Link>}
    </section>
  );
}
export function ResetPage({ forgot = false }: { forgot?: boolean }) {
  const [stage, setStage] = useState(forgot ? "email" : "password"),
    [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState(""),
    [token, setToken] = useState(""),
    [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [resending, setResending] = useState(false);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  async function sendCode(address: string) {
    const result = await api<{ challenge_id: string; message: string }>(
      "/auth/forgot-password",
      { email: address },
    );
    setEmail(address);
    setChallenge(result.challenge_id);
    setCooldown(60);
    setNotice(result.message);
    setStage("code");
  }
  return (
    <section className="lm-auth">
      <h1>{stage === "done" ? "Password updated" : "Recover your account"}</h1>
      {notice && (
        <p role="status" className="lm-banner">
          {notice}
        </p>
      )}
      {stage === "email" && (
        <Form
          submit="Send reset code"
          onSubmit={async (f) => sendCode(text(f, "email"))}
        >
          <Field name="email" label="Email address" type="email" />
        </Form>
      )}
      {stage === "code" && (
        <>
          <p>
            Enter the six-digit code sent to {email}. It expires five minutes
            after your request.
          </p>
          <Form
            submit="Verify code"
            onSubmit={async (f) => {
              const result = await api<{ token: string }>("/auth/verify-otp", {
                email,
                challenge_id: challenge,
                otp: text(f, "otp"),
              });
              setToken(result.token);
              setNotice("");
              setStage("password");
            }}
          >
            <Field
              name="otp"
              label="Six-digit code"
              minLength={6}
              maxLength={6}
            />
          </Form>
          <button
            className="lm-link"
            disabled={cooldown > 0 || resending}
            onClick={() => {
              setError("");
              setResending(true);
              void sendCode(email)
                .catch((e) => setError(e.message))
                .finally(() => setResending(false));
            }}
          >
            {cooldown
              ? "Resend in " + cooldown + "s"
              : resending
                ? "Sending…"
                : "Resend code"}
          </button>
          <button
            className="lm-link"
            onClick={() => {
              setStage("email");
              setNotice("");
            }}
          >
            Use another email
          </button>
          {error && (
            <p role="alert" className="lm-error">
              {error}
            </p>
          )}
        </>
      )}
      {stage === "password" && (
        <Form
          submit="Reset password"
          onSubmit={async (f) => {
            const password = text(f, "password");
            if (password !== text(f, "confirm_password"))
              throw new Error("The passwords do not match.");
            const resetToken =
              token ||
              new URLSearchParams(window.location.hash.slice(1)).get("token");
            if (!resetToken)
              throw new Error("Request and verify a reset code first.");
            await api("/auth/reset", { token: resetToken, password });
            history.replaceState(
              null,
              "",
              forgot ? "/forgot-password" : "/reset-password",
            );
            setToken("");
            setStage("done");
            setNotice("All previous sessions have been signed out.");
          }}
        >
          <Field
            name="password"
            label="New password"
            type="password"
            minLength={6}
            maxLength={128}
          />
          <Field
            name="confirm_password"
            label="Confirm password"
            type="password"
            minLength={6}
            maxLength={128}
          />
        </Form>
      )}
      <p>
        <Link href="/login">Back to login</Link>
      </p>
    </section>
  );
}
