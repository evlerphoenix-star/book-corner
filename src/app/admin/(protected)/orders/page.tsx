import Link from 'next/link';

import { requireAdmin } from '@/lib/admin/require-admin';

export const dynamic = 'force-dynamic';

interface OrderRow {
  id: string;
  order_reference: string;
  customer_name: string;
  delivery_method: 'EMAIL' | 'WHATSAPP';
  payment_method: 'EFT' | 'CASH';
  payment_status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  fulfilment_status: 'NOT_FULFILLED' | 'PARTIALLY_FULFILLED' | 'FULFILLED';
  total_cents: number;
  created_at: string;
  order_items: Array<{ id: string }> | null;
}

function formatRand(cents: number) {
  return `R ${(cents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-ZA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function statusClass(status: string) {
  if (status === 'PAID' || status === 'FULFILLED') return 'bg-emerald-100 text-emerald-800';
  if (status === 'CANCELLED' || status === 'REFUNDED') return 'bg-stone-200 text-stone-700';
  return 'bg-amber-100 text-amber-800';
}

export default async function AdminOrdersPage({ searchParams }: {
  searchParams?: { filter?: string; error?: string };
}) {
  const { supabase } = await requireAdmin();
  const filter = searchParams?.filter ?? 'all';

  let query = supabase
    .from('orders')
    .select('id, order_reference, customer_name, delivery_method, payment_method, payment_status, fulfilment_status, total_cents, created_at, order_items(id)')
    .order('created_at', { ascending: false })
    .limit(250);

  if (filter === 'pending') query = query.eq('payment_status', 'PENDING');
  if (filter === 'paid') query = query.eq('payment_status', 'PAID');
  if (filter === 'fulfilment') {
    query = query.eq('payment_status', 'PAID').neq('fulfilment_status', 'FULFILLED');
  }
  if (filter === 'closed') {
    query = query.in('payment_status', ['CANCELLED', 'REFUNDED']);
  }

  const { data, error } = await query;
  const orders = (data ?? []) as OrderRow[];

  const filters = [
    ['all', 'All orders'],
    ['pending', 'Pending payment'],
    ['paid', 'Paid'],
    ['fulfilment', 'Awaiting delivery'],
    ['closed', 'Cancelled / refunded'],
  ] as const;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-col gap-4 border-b border-stone-300 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">Manual order workflow</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Orders</h2>
          <p className="mt-2 text-sm text-stone-600">Verify payments, prepare secure delivery links and record fulfilment.</p>
        </div>
        <Link className="text-sm font-semibold text-amber-800 hover:underline" href="/">Open public shop</Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
          <Link
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${filter === value ? 'bg-stone-950 text-white' : 'border border-stone-300 bg-white text-stone-700 hover:border-amber-500'}`}
            href={value === 'all' ? '/admin/orders' : `/admin/orders?filter=${value}`}
            key={value}
          >
            {label}
          </Link>
        ))}
      </div>

      {searchParams?.error && (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          The requested order action could not be completed.
        </p>
      )}

      <section className="mt-6 overflow-hidden rounded-2xl border border-stone-300 bg-white shadow-sm">
        {error ? (
          <p className="p-8 text-red-700">Orders could not be loaded.</p>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-serif text-2xl font-semibold">No matching orders</h3>
            <p className="mt-2 text-stone-500">New customer orders will appear here automatically.</p>
          </div>
        ) : (
          <div className="divide-y divide-stone-200">
            {orders.map((order) => (
              <Link
                className="grid gap-4 p-5 transition hover:bg-amber-50/50 sm:grid-cols-[1.2fr_1fr_auto] sm:items-center"
                href={`/admin/orders/${order.id}`}
                key={order.id}
              >
                <div>
                  <p className="font-mono text-sm font-semibold text-amber-900">{order.order_reference}</p>
                  <h3 className="mt-1 font-semibold text-stone-950">{order.customer_name}</h3>
                  <p className="mt-1 text-xs text-stone-500">{formatDate(order.created_at)} · {order.order_items?.length ?? 0} title(s)</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className={`rounded-full px-2.5 py-1 ${statusClass(order.payment_status)}`}>{order.payment_status.replace('_', ' ')}</span>
                  <span className={`rounded-full px-2.5 py-1 ${statusClass(order.fulfilment_status)}`}>{order.fulfilment_status.replaceAll('_', ' ')}</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-700">{order.payment_method}</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-700">{order.delivery_method}</span>
                </div>
                <p className="font-serif text-2xl font-semibold text-stone-950">{formatRand(order.total_cents)}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
