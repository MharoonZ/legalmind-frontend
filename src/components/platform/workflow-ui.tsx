"use client";
/** Transitional: only the breadcrumb helper remains. Prefer PageHeader's `breadcrumbs`. */
import Link from "next/link";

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
