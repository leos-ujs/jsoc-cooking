// Shown while a page's data loads: grey shapes roughly where things will be.
export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8" aria-busy>
      <p className="sr-only">{label}</p>
      <div aria-hidden className="space-y-4 motion-safe:animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-gray-200" />
        <div className="h-4 w-72 max-w-full rounded bg-gray-100" />
        <div className="h-36 rounded-xl bg-gray-100" />
        <div className="h-36 rounded-xl bg-gray-100" />
      </div>
    </main>
  );
}
