import type { Metadata } from "next";
import { requireLocalAdmin } from "../../../local-admin-only";
import SimpleReview from "./simple-review";

export const metadata: Metadata = { title: "Review saved legal data | LegalMind" };

export default async function ReviewSavedDataPage({ params, searchParams }: {
  params: Promise<{ versionId: string }>;
  searchParams: Promise<{ file?: string }>;
}) {
  await requireLocalAdmin();
  const { versionId } = await params;
  const { file } = await searchParams;
  return <SimpleReview versionId={versionId} fileId={file ?? ""} />;
}
