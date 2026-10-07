import type { Metadata } from "next";
import LegalIngestForm from "./legal-ingest-form";
import { requireLocalAdmin } from "./local-admin-only";

export const metadata: Metadata = { title: "Legal document intake and review | LegalMind" };

export default async function LegalIngestPage() {
  await requireLocalAdmin();
  return <LegalIngestForm />;
}
