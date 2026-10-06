import LegalIngestForm from "./legal-ingest-form";
import { requireLocalAdmin } from "./local-admin-only";

export default async function LegalIngestPage() {
  await requireLocalAdmin();
  return <LegalIngestForm />;
}
