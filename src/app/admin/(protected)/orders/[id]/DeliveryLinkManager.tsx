'use client';

import { useMemo, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import {
  createDeliveryLinks,
  recordDelivery,
  revokeDeliveryLinks,
  type DeliveryLinkActionState,
} from '../actions';

export interface DeliveryLinkMetadata {
  id: string;
  format: 'PDF' | 'EPUB';
  expires_at: string;
  max_downloads: number;
  download_count: number;
  delivered_at: string | null;
  last_downloaded_at: string | null;
  revoked_at: string | null;
  created_at: string;
  order_items: { title_snapshot: string } | null;
}

export interface DeliveryEventMetadata {
  id: string;
  event_type: 'LINKS_CREATED' | 'LINKS_REVOKED' | 'DELIVERY_RECORDED' | 'DOWNLOAD_ACCESSED';
  channel: 'EMAIL' | 'WHATSAPP' | null;
  recipient: string | null;
  note: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface Props {
  orderId: string;
  orderReference: string;
  customerName: string;
  deliveryMethod: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  existingLinks: DeliveryLinkMetadata[];
  events: DeliveryEventMetadata[];
  fulfilmentStatus: 'NOT_FULFILLED' | 'PARTIALLY_FULFILLED' | 'FULFILLED';
}

const initialState: DeliveryLinkActionState = {
  status: 'idle',
  message: '',
  links: [],
};

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-ZA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function GenerateButton() {
  const { pending } = useFormStatus();
  return (
    <button
      className="rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-800 disabled:cursor-wait disabled:opacity-60"
      disabled={pending}
      type="submit"
    >
      {pending ? 'Creating secure links…' : 'Create / regenerate secure links'}
    </button>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:border-amber-500 hover:text-amber-800"
      onClick={copy}
      type="button"
    >
      {copied ? 'Copied' : label}
    </button>
  );
}

function eventLabel(type: DeliveryEventMetadata['event_type']) {
  if (type === 'LINKS_CREATED') return 'Secure links created';
  if (type === 'LINKS_REVOKED') return 'Secure links revoked';
  if (type === 'DELIVERY_RECORDED') return 'Delivery recorded';
  return 'Customer download accessed';
}

export function DeliveryLinkManager({
  orderId,
  orderReference,
  customerName,
  deliveryMethod,
  recipient,
  existingLinks,
  events,
  fulfilmentStatus,
}: Props) {
  const [state, formAction] = useFormState(createDeliveryLinks, initialState);

  const deliveryMessage = useMemo(() => {
    if (state.links.length === 0) return '';

    const linkLines = state.links
      .map((link) => `${link.title} (${link.format}): ${link.url}`)
      .join('\n');

    return [
      `Hello ${customerName},`,
      '',
      `Payment for Book Corner order ${orderReference} has been confirmed.`,
      'Your secure download link(s) are below:',
      '',
      linkLines,
      '',
      'The links expire after 24 hours and have a limited number of downloads. Please keep them private.',
      '',
      'Thank you,',
      'Book Corner',
    ].join('\n');
  }, [customerName, orderReference, state.links]);

  const mailtoUrl = deliveryMethod === 'EMAIL' && deliveryMessage
    ? `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(`Book Corner order ${orderReference}`)}&body=${encodeURIComponent(deliveryMessage)}`
    : null;

  const whatsappNumber = recipient.replace(/[^0-9]/g, '').replace(/^0/, '27');
  const whatsappUrl = deliveryMethod === 'WHATSAPP' && deliveryMessage
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(deliveryMessage)}`
    : null;

  const activeLinks = existingLinks.filter((link) => !link.revoked_at && new Date(link.expires_at).getTime() > Date.now());

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-serif text-2xl font-semibold">Secure delivery links</h3>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Customer links use a revocable Book Corner token. The private Storage path remains hidden, and each actual download receives only a 60-second Supabase signed URL.
        </p>
      </div>

      {activeLinks.length > 0 && state.links.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">{activeLinks.length} active link{activeLinks.length === 1 ? '' : 's'} already exist.</p>
          <p className="mt-1 leading-6">Raw tokens are not stored, so regenerate the links when you need fresh copyable URLs. Existing links will be revoked automatically.</p>
        </div>
      )}

      <form action={formAction} className="rounded-xl border border-stone-200 bg-stone-50 p-4">
        <input name="order_id" type="hidden" value={orderId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-stone-700">
            Link lifetime
            <select className="checkout-input mt-2" defaultValue="24" name="expires_hours">
              <option value="6">6 hours</option>
              <option value="12">12 hours</option>
              <option value="24">24 hours</option>
              <option value="48">48 hours</option>
              <option value="72">72 hours</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-stone-700">
            Downloads allowed per file
            <select className="checkout-input mt-2" defaultValue="3" name="max_downloads">
              <option value="1">1 download</option>
              <option value="2">2 downloads</option>
              <option value="3">3 downloads</option>
              <option value="5">5 downloads</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <GenerateButton />
        </div>
      </form>

      {state.status !== 'idle' && (
        <p className={`rounded-xl border px-4 py-3 text-sm ${state.status === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-800'}`}>
          {state.message}
        </p>
      )}

      {state.links.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p className="font-semibold">Copy or send these links now.</p>
            <p className="mt-1 leading-6">For security, the raw tokens disappear when this page is refreshed. You can regenerate them later.</p>
          </div>

          {state.links.map((link) => (
            <div className="rounded-xl border border-stone-200 p-4" key={link.id}>
              <p className="font-semibold">{link.title}</p>
              <p className="mt-1 text-xs text-stone-500">
                {link.format} · expires {formatDate(link.expiresAt)} · maximum {link.maxDownloads} downloads
              </p>
              <p className="mt-3 break-all rounded-lg bg-stone-100 p-3 font-mono text-xs text-stone-700">{link.url}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a className="rounded-lg bg-stone-950 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800" href={link.url} rel="noreferrer" target="_blank">Test customer link</a>
                <CopyButton label="Copy secure link" value={link.url} />
              </div>
            </div>
          ))}

          <div className="rounded-xl border border-stone-200 p-4">
            <p className="font-semibold">Prepared customer message</p>
            <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-stone-100 p-3 text-xs leading-5 text-stone-700">{deliveryMessage}</pre>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton label="Copy full message" value={deliveryMessage} />
              {mailtoUrl && <a className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800" href={mailtoUrl}>Open email</a>}
              {whatsappUrl && <a className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800" href={whatsappUrl} rel="noreferrer" target="_blank">Open WhatsApp</a>}
            </div>
          </div>

          {fulfilmentStatus !== 'FULFILLED' && (
            <form action={recordDelivery} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <input name="order_id" type="hidden" value={orderId} />
              <input name="channel" type="hidden" value={deliveryMethod} />
              <input name="recipient" type="hidden" value={recipient} />
              <label className="text-sm font-semibold text-emerald-950">
                Delivery note (optional)
                <input className="checkout-input mt-2" maxLength={1000} name="delivery_note" placeholder="Example: Sent by email at 14:30" />
              </label>
              <button className="mt-3 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800" type="submit">
                I sent the links — record delivery
              </button>
            </form>
          )}
        </div>
      )}

      {existingLinks.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="font-semibold">Link status</h4>
            <form action={revokeDeliveryLinks}>
              <input name="order_id" type="hidden" value={orderId} />
              <button className="rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50" type="submit">Revoke current links</button>
            </form>
          </div>
          <div className="mt-3 space-y-2">
            {existingLinks.slice(0, 12).map((link) => {
              const expired = new Date(link.expires_at).getTime() <= Date.now();
              const stateLabel = link.revoked_at ? 'Revoked' : expired ? 'Expired' : link.download_count >= link.max_downloads ? 'Limit reached' : 'Active';
              return (
                <div className="rounded-lg border border-stone-200 px-3 py-3 text-xs" key={link.id}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold">{link.order_items?.title_snapshot ?? 'Book'} · {link.format}</span>
                    <span>{stateLabel}</span>
                  </div>
                  <p className="mt-1 text-stone-500">Downloads {link.download_count}/{link.max_downloads} · expires {formatDate(link.expires_at)}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {events.length > 0 && (
        <div>
          <h4 className="font-semibold">Delivery audit trail</h4>
          <div className="mt-3 space-y-2">
            {events.slice(0, 20).map((event) => (
              <div className="rounded-lg border border-stone-200 px-3 py-3 text-xs" key={event.id}>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold">{eventLabel(event.event_type)}</span>
                  <span className="text-stone-500">{formatDate(event.created_at)}</span>
                </div>
                {(event.channel || event.recipient) && <p className="mt-1 text-stone-600">{event.channel ?? ''} {event.recipient ?? ''}</p>}
                {event.note && <p className="mt-1 whitespace-pre-wrap text-stone-600">{event.note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
