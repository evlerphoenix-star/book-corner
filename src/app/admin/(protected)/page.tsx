export const dynamic = 'force-dynamic';

export default function AdminDashboardPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-3 border-b border-stone-300 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
            Secure administrator area
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Dashboard</h2>
        </div>
        <p className="max-w-xl text-sm leading-6 text-stone-600">
          Authentication and administrator authorisation are active. Book and order management
          will be connected in the next build phase.
        </p>
      </div>

      <section className="mt-8 grid gap-5 md:grid-cols-3">
        <article className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-stone-500">Books</p>
          <p className="mt-3 text-3xl font-bold">—</p>
          <p className="mt-2 text-sm text-stone-500">Management coming next</p>
        </article>
        <article className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-stone-500">Pending payments</p>
          <p className="mt-3 text-3xl font-bold">—</p>
          <p className="mt-2 text-sm text-stone-500">Order workflow not connected yet</p>
        </article>
        <article className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-stone-500">Awaiting fulfilment</p>
          <p className="mt-3 text-3xl font-bold">—</p>
          <p className="mt-2 text-sm text-stone-500">Manual delivery workflow coming next</p>
        </article>
      </section>

      <section className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
        <h3 className="font-semibold">Security status: active</h3>
        <p className="mt-2 text-sm leading-6 text-emerald-900/80">
          This page requires a valid Supabase session and membership in the Book Corner
          administrator table. Public visitors cannot open it.
        </p>
      </section>
    </div>
  );
}
