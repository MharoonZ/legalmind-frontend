import { requireLocalAdmin } from "../../local-admin-only";
import DraftStructureInspector from "./structure-inspector";

export default async function DraftRevisionPage({ params }: {
  params: Promise<{ revisionId: string }>;
}) {
  await requireLocalAdmin();
  const { revisionId } = await params;
  return <DraftStructureInspector revisionId={revisionId} />;
}
