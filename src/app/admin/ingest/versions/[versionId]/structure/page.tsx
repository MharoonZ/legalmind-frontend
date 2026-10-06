import { requireLocalAdmin } from "../../../local-admin-only";
import StructureSourcePicker from "./structure-source-picker";

export default async function StructureSourcesPage({ params }: {
  params: Promise<{ versionId: string }>;
}) {
  await requireLocalAdmin();
  const { versionId } = await params;
  return <StructureSourcePicker versionId={versionId} />;
}
