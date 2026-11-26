"use client";
import Link from "next/link";
import { useState } from "react";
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
  const [done, setDone] = useState(false);
  if (forgot)
    return (
      <section className="lm-auth">
        <h1>Recover your account</h1>
        <p>
          Contact your LegalMind administrator to verify your identity and
          request a private password reset link. Reset links expire after 30
          minutes.
        </p>
        <Link href="/login">Back to login</Link>
      </section>
    );
  return (
    <section className="lm-auth">
      <h1>Choose a new password</h1>
      {done ? (
        <p>
          Your password has been reset. <Link href="/login">Log in</Link>
        </p>
      ) : (
        <Form
          submit="Reset password"
          onSubmit={async (f) => {
            const token = new URLSearchParams(
              window.location.hash.slice(1),
            ).get("token");
            if (!token)
              throw new Error(
                "Open the reset link provided by your administrator.",
              );
            await api("/auth/reset", { token, password: text(f, "password") });
            history.replaceState(null, "", "/reset-password");
            setDone(true);
          }}
        >
          <Field
            label="New password (at least 6 characters)"
            name="password"
            type="password"
            minLength={6}
          />
        </Form>
      )}
    </section>
  );
}
