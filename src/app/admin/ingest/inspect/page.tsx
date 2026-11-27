import { requireLocalAdmin } from "@/lib/local-admin";
import PdfInspector from "./pdf-inspector";

export default async function InspectorPage({ searchParams }: {
  searchParams: Promise<{ file?: string | string[] }>;
}) {
  await requireLocalAdmin();
  const { file } = await searchParams;
  return (
    <div className="legacy-tool">
      <PdfInspector initialFileId={typeof file === "string" ? file : ""} />
    </div>
  );
}
