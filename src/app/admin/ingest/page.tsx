import { requireLocalAdmin } from "@/lib/local-admin";
import LegalIngestForm from "./legal-ingest-form";

export default async function LegalIngestPage() {
  // This page has no login yet. Never render it from a hosted build or LAN URL.
  await requireLocalAdmin();

  return (
    <div className="legacy-tool">
      <LegalIngestForm />
    </div>
  );
}
