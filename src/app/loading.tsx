import { PageSkeleton } from "@/components/platform/ui";

export default function Loading() {
  return (
    <main className="lm-page" aria-busy="true">
      <PageSkeleton />
    </main>
  );
}
