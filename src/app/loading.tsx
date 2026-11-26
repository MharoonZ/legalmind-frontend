export default function Loading() {
  return (
    <main className="lm-container lm-route-loading" aria-busy="true">
      <span className="lm-skeleton" />
      <span className="lm-skeleton short" />
      <p role="status">Opening your workspace…</p>
    </main>
  );
}
