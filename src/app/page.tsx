import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">LegalMind</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Legal corpus in preparation</h1>
      <p className="mt-5 max-w-xl leading-7 text-stone-600">
        The old 30-section question-answering prototype has been retired. We are reviewing
        complete legal PDFs before building the new search and answer pipeline.
      </p>
      {process.env.NODE_ENV !== "production" && (
        <Link
          href="/admin/ingest"
          className="mt-8 w-fit rounded-lg bg-emerald-900 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Open local ingestion review
        </Link>
      )}
    </main>
  );
}
