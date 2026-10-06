import ExtractionInspector from "./extraction-inspector";
import { requireLocalAdmin } from "../local-admin-only";

export default async function InspectorPage({
  params,
  searchParams,
}: {
  params: Promise<{ fileId: string }>;
  searchParams: Promise<{ page?: string; block?: string }>;
}) {
  await requireLocalAdmin();
  const { fileId } = await params;
  const query = await searchParams;
  const pageIndex = Number(query.page);
  return <ExtractionInspector fileId={fileId}
    initialPageIndex={Number.isInteger(pageIndex) && pageIndex > 0 ? pageIndex : 1}
    initialBlockId={query.block ?? null} />;
}
