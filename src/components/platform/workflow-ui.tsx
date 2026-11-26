"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/platform";
import { Form, State, useData } from "./ui";

export function Breadcrumbs({
  section,
  title,
}: {
  section: "agreements" | "cases";
  title?: string;
}) {
  return (
    <nav className="lm-breadcrumbs" aria-label="Breadcrumb">
      <Link href="/dashboard">Dashboard</Link>
      <span aria-hidden="true">/</span>
      <Link href={"/" + section}>
        {section === "cases" ? "Cases" : "Agreements"}
      </Link>
      {title && (
        <>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{title}</span>
        </>
      )}
    </nav>
  );
}

export function LiveFind() {
  return (
    <details className="lm-livefind">
      <summary>Find a Wakeel</summary>
      <p>Connect with a verified professional for your legal work.</p>
      <Link className="lm-button secondary" href="/wakeels">
        Browse verified Wakeels
      </Link>
    </details>
  );
}

type Preferences = Record<
  "messages" | "agreements" | "cases" | "account",
  boolean
>;
export function EmailPreferences() {
  const data = useData<Preferences>("/auth/email-preferences");
  const [saved, setSaved] = useState(false);
  return (
    <section className="lm-card">
      <h2>Email notifications</h2>
      <p>
        Choose which updates reach your inbox. Password recovery and security
        emails are always enabled.
      </p>
      <State loading={!data.data} error={data.error} />
      {data.data && (
        <Form
          key={JSON.stringify(data.data)}
          submit="Save email preferences"
          onSubmit={async (f) => {
            await api(
              "/auth/email-preferences",
              Object.fromEntries(
                ["messages", "agreements", "cases", "account"].map((key) => [
                  key,
                  f.get(key) === "on",
                ]),
              ),
            );
            setSaved(true);
            await data.reload();
          }}
        >
          {(["messages", "agreements", "cases", "account"] as const).map(
            (key) => (
              <label key={key} className="lm-check">
                <input
                  type="checkbox"
                  name={key}
                  defaultChecked={data.data![key]}
                />
                {key === "account"
                  ? "Account updates"
                  : key[0].toUpperCase() + key.slice(1)}
              </label>
            ),
          )}
        </Form>
      )}
      {saved && <p role="status">Preferences saved.</p>}
    </section>
  );
}

export function NotificationCount() {
  const count = useData<{ unread: number }>("/notifications/count");
  return count.data?.unread ? (
    <span
      className="lm-count"
      aria-label={count.data.unread + " unread notifications"}
    >
      {count.data.unread > 99 ? "99+" : count.data.unread}
    </span>
  ) : null;
}
