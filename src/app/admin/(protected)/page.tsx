import Link from 'next/link';

import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [booksResult, pendingResult, fulfilmentResult] = await Promise.all([
    supabase.from('books').select('*', { count: 'exact', head: true }),
    supabase
      .from('orders')
      .select('*', { count: 'exact', head: true })
      .eq('payment_status', 'PENDING'),
    supabase
      .from('orders')
      .select('*', { count: 'exact', head: true })
      .neq('fulfilment_status', 'FULFILLED')
      .eq('payment_status', 'PAID'),
  ]);

  const cards = [
    {
      label: 'Books',
      value: booksResult.count ?? 0,
      detail: 'Manage catalogue',
      href: '/admin/books',
    },
    {
      label: 'Pending payments',
      value: pendingResult.count ?? 0,
      detail: 'Review and reconcile orders',
      href: '/admin/orders?filter=pending',
    },
    {
      label: 'Awaiting fulfilment',
      value: fulfilmentResult.count ?? 0,
      detail: 'Prepare secure delivery links',
      href: '/admin/orders?filter=fulfilment',
    },
  ];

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
          Catalogue and order management are active. Payments and digital delivery remain under
          administrator control.
        </p>
      </div>

      <section className="mt-8 grid gap-5 md:grid-cols-3">
        {cards.map((card) => {
          const content = (
            <article className="h-full rounded-xl border border-stone-300 bg-white p-5 shadow-sm transition hover:border-amber-400">
              <p className="text-sm font-medium text-stone-500">{card.label}</p>
              <p className="mt-3 text-3xl font-bold">{card.value}</p>
              <p className="mt-2 text-sm text-stone-500">{card.detail}</p>
            </article>
          );

          return card.href ? (
            <Link key={card.label} href={card.href}>
              {content}
            </Link>
          ) : (
            <div key={card.label}>{content}</div>
          );
        })}
      </section>

      <section className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
        <h3 className="font-semibold">Security status: active</h3>
        <p className="mt-2 text-sm leading-6 text-emerald-900/80">
          This area requires a valid Supabase session and membership in the Book Corner
          administrator table. Paid book files remain in private storage.
        </p>
      </section>
    </div>
  );
}
