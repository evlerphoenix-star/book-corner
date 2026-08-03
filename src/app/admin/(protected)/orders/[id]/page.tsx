import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  DeliveryLinkManager,
  type DeliveryEventMetadata,
  type DeliveryLinkMetadata,
} from './DeliveryLinkManager';
import { requireAdmin } from '@/lib/admin/require-admin';

import { saveAdminNote, transitionOrder } from '../actions';

export const dynamic = 'force-dynamic';

interface OrderItemRow {
  id: string;
  book_id: string | null;
  title_snapshot: string;
  author_snapshot: string;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
}

interface OrderRow {
  id: string;
  order_reference: string;
  payment_reference: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  delivery_method: 'EMAIL' | 'WHATSAPP';
  payment_method: 'EFT' | 'CASH';
  payment_status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  fulfilment_status: 'NOT_FULFILLED' | 'PARTIALLY_FULFILLED' | 'FULFILLED';
  total_cents: number;
  customer_note: string | null;
  admin_note: string | null;
  paid_at: string | null;
  fulfilled_at: string | null;
  created_at: string;
  order_items: OrderItemRow[];
}

function formatRand(cents: number) {
  return `R ${(cents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function ActionButton({ action, label, tone = 'default' }: { action: string; label: string; tone?: 'default' | 'danger' | 'success' }) {
  const classes = tone === 'success'
    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
    : tone === 'danger'
      ? 'border border-red-300 bg-white text-red-700 hover:bg-red-50'
      : 'border border-stone-300 bg-white text-stone-800 hover:border-amber-500';

  return (
    <button className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${classes}`} name="action" type="submit" value={action}>
      {label}
    </button>
  );
}

export default async function AdminOrderDetailPage({ params, searchParams }: {
  params: { id: string };
  searchParams?: { status?: string; error?: string };
}) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from('orders')
    .select('id, order_reference, payment_reference, customer_name, customer_email, customer_phone, delivery_method, payment_method, payment_status, fulfilment_status, total_cents, customer_note, admin_note, paid_at, fulfilled_at, created_at, order_items(id, book_id, title_snapshot, author_snapshot, unit_price_cents, quantity, line_total_cents)')
    .eq('id', params.id)
    .maybeSingle();

  if (error || !data) notFound();
  const order = data as OrderRow;
  const orderItems = order.order_items ?? [];

  let deliveryLinks: DeliveryLinkMetadata[] = [];
  let deliveryEvents: DeliveryEventMetadata[] = [];

  if (order.payment_status === 'PAID') {
    const [linksResult, eventsResult] = await Promise.all([
      supabase
        .from('order_delivery_links')
        .select('id, format, expires_at, max_downloads, download_count, delivered_at, last_downloaded_at, revoked_at, created_at, order_items(title_snapshot)')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('order_delivery_events')
        .select('id, event_type, channel, recipient, note, metadata, created_at')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    deliveryLinks = (linksResult.data ?? []) as unknown as DeliveryLinkMetadata[];
    deliveryEvents = (eventsResult.data ?? []) as DeliveryEventMetadata[];
  }

  const recipient = order.delivery_method === 'EMAIL'
    ? order.customer_email ?? ''
    : order.customer_phone ?? '';

  const statusMessage = searchParams?.status === 'delivered'
    ? 'Delivery recorded and the order marked fulfilled.'
    : searchParams?.status === 'links-revoked'
      ? 'Current customer delivery links were revoked.'
      : 'Order updated successfully.';

  return (
    <div className="mx-auto max-w-6xl">
      <Link className="text-sm font-semibold text-amber-800 hover:underline" href="/admin/orders">← Back to orders</Link>

      <div className="mt-5 flex flex-col gap-4 border-b border-stone-300 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-sm font-semibold text-amber-800">{order.order_reference}</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">{order.customer_name}</h2>
          <p className="mt-2 text-sm text-stone-500">Created {formatDate(order.created_at)}</p>
        </div>
        <p className="font-serif text-3xl font-semibold">{formatRand(order.total_cents)}</p>
      </div>

      {searchParams?.status && (
        <p className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMessage}
        </p>
      )}
      {searchParams?.error && (
        <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          The requested change could not be completed. The order was not altered.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            <h3 className="font-serif text-2xl font-semibold">Order contents</h3>
            <div className="mt-4 divide-y divide-stone-200">
              {orderItems.map((item) => (
                <div className="grid gap-2 py-4 first:pt-0 sm:grid-cols-[1fr_auto]" key={item.id}>
                  <div>
                    <p className="font-semibold">{item.title_snapshot}</p>
                    <p className="text-sm text-stone-500">{item.author_snapshot} · Quantity {item.quantity}</p>
                  </div>
                  <p className="font-semibold">{formatRand(item.line_total_cents)}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            <h3 className="font-serif text-2xl font-semibold">Customer and delivery</h3>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Delivery method</dt><dd className="mt-1 font-semibold">{order.delivery_method}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Payment method</dt><dd className="mt-1 font-semibold">{order.payment_method}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Email</dt><dd className="mt-1 break-all">{order.customer_email || '—'}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Phone / WhatsApp</dt><dd className="mt-1">{order.customer_phone || '—'}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Payment reference</dt><dd className="mt-1 font-mono font-semibold">{order.payment_reference}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Customer note</dt><dd className="mt-1 whitespace-pre-wrap">{order.customer_note || '—'}</dd></div>
            </dl>
          </section>

          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            <h3 className="font-serif text-2xl font-semibold">Administrator note</h3>
            <form action={saveAdminNote} className="mt-4">
              <input name="order_id" type="hidden" value={order.id} />
              <textarea className="checkout-input min-h-32 resize-y" defaultValue={order.admin_note ?? ''} maxLength={4000} name="admin_note" />
              <button className="mt-3 rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800" type="submit">Save note</button>
            </form>
          </section>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            <h3 className="font-serif text-2xl font-semibold">Status</h3>
            <dl className="mt-5 grid gap-4">
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Payment</dt><dd className="mt-1 font-semibold">{order.payment_status}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Paid at</dt><dd className="mt-1">{formatDate(order.paid_at)}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Fulfilment</dt><dd className="mt-1 font-semibold">{order.fulfilment_status.replaceAll('_', ' ')}</dd></div>
              <div><dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Fulfilled at</dt><dd className="mt-1">{formatDate(order.fulfilled_at)}</dd></div>
            </dl>

            <form action={transitionOrder} className="mt-6 flex flex-wrap gap-2">
              <input name="order_id" type="hidden" value={order.id} />
              {order.payment_status === 'PENDING' && <ActionButton action="MARK_PAID" label="Mark payment received" tone="success" />}
              {order.payment_status === 'PENDING' && <ActionButton action="CANCEL" label="Cancel order" tone="danger" />}
              {order.payment_status === 'PAID' && order.fulfilment_status === 'NOT_FULFILLED' && <ActionButton action="MARK_PENDING" label="Return to pending" />}
              {order.payment_status === 'PAID' && <ActionButton action="REFUND" label="Record refund" tone="danger" />}
              {order.fulfilment_status === 'FULFILLED' && <ActionButton action="REOPEN_FULFILMENT" label="Reopen delivery" />}
            </form>
          </section>

          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
            {order.payment_status !== 'PAID' ? (
              <div>
                <h3 className="font-serif text-2xl font-semibold">Secure delivery</h3>
                <p className="mt-3 text-sm leading-6 text-stone-600">Delivery controls remain locked until the payment is marked as received.</p>
              </div>
            ) : !recipient ? (
              <div>
                <h3 className="font-serif text-2xl font-semibold">Secure delivery</h3>
                <p className="mt-3 text-sm leading-6 text-red-700">The selected delivery contact is missing. Correct the order before generating links.</p>
              </div>
            ) : (
              <DeliveryLinkManager
                customerName={order.customer_name}
                deliveryMethod={order.delivery_method}
                events={deliveryEvents}
                existingLinks={deliveryLinks}
                fulfilmentStatus={order.fulfilment_status}
                orderId={order.id}
                orderReference={order.order_reference}
                recipient={recipient}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
