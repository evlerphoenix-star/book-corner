'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from '@/lib/admin/require-admin';

const ALLOWED_ACTIONS = new Set([
  'MARK_PAID',
  'MARK_PENDING',
  'CANCEL',
  'REFUND',
  'MARK_FULFILLED',
  'REOPEN_FULFILMENT',
]);

export interface GeneratedDeliveryLink {
  id: string;
  title: string;
  format: 'PDF' | 'EPUB';
  url: string;
  expiresAt: string;
  maxDownloads: number;
}

export interface DeliveryLinkActionState {
  status: 'idle' | 'success' | 'error';
  message: string;
  links: GeneratedDeliveryLink[];
}

interface DeliveryLinkRpcRow {
  link_id: string;
  title: string;
  format: 'PDF' | 'EPUB';
  token: string;
  expires_at: string;
  max_downloads: number;
}

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function integerValue(formData: FormData, key: string, fallback: number): number {
  const parsed = Number.parseInt(stringValue(formData, key), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function storeOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_STORE_DOMAIN?.trim();

  if (configured) {
    return /^https?:\/\//i.test(configured)
      ? configured.replace(/\/$/, '')
      : `https://${configured.replace(/\/$/, '')}`;
  }

  const requestHeaders = headers();
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host');
  const protocol = requestHeaders.get('x-forwarded-proto') ?? (host?.includes('localhost') ? 'http' : 'https');

  return host ? `${protocol}://${host}` : 'http://localhost:3000';
}

export async function transitionOrder(formData: FormData) {
  const orderId = stringValue(formData, 'order_id');
  const action = stringValue(formData, 'action').toUpperCase();

  if (!isUuid(orderId) || !ALLOWED_ACTIONS.has(action)) {
    redirect('/admin/orders?error=invalid-action');
  }

  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('transition_book_corner_order', {
    p_order_id: orderId,
    p_action: action,
  });

  if (error) {
    redirect(`/admin/orders/${orderId}?error=transition-failed`);
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?status=updated`);
}

export async function saveAdminNote(formData: FormData) {
  const orderId = stringValue(formData, 'order_id');
  const note = stringValue(formData, 'admin_note');

  if (!isUuid(orderId)) {
    redirect('/admin/orders?error=invalid-order');
  }
  if (note.length > 4000) {
    redirect(`/admin/orders/${orderId}?error=note-too-long`);
  }

  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from('orders')
    .update({ admin_note: note || null })
    .eq('id', orderId);

  if (error) {
    redirect(`/admin/orders/${orderId}?error=note-failed`);
  }

  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?status=note-saved`);
}

export async function createDeliveryLinks(
  _previousState: DeliveryLinkActionState,
  formData: FormData,
): Promise<DeliveryLinkActionState> {
  const orderId = stringValue(formData, 'order_id');
  const expiresHours = integerValue(formData, 'expires_hours', 24);
  const maxDownloads = integerValue(formData, 'max_downloads', 3);

  if (!isUuid(orderId)) {
    return { status: 'error', message: 'The order identifier is invalid.', links: [] };
  }

  if (expiresHours < 1 || expiresHours > 168 || maxDownloads < 1 || maxDownloads > 20) {
    return { status: 'error', message: 'Choose an expiry and download limit within the permitted range.', links: [] };
  }

  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('create_book_corner_delivery_links', {
    p_order_id: orderId,
    p_expires_hours: expiresHours,
    p_max_downloads: maxDownloads,
  });

  if (error || !data || data.length === 0) {
    return {
      status: 'error',
      message: error?.message ?? 'No private book file was available for this order.',
      links: [],
    };
  }

  const origin = storeOrigin();
  const links = (data as DeliveryLinkRpcRow[]).map((row) => ({
    id: row.link_id,
    title: row.title,
    format: row.format,
    url: `${origin}/download/${row.token}`,
    expiresAt: row.expires_at,
    maxDownloads: row.max_downloads,
  }));

  revalidatePath(`/admin/orders/${orderId}`);

  return {
    status: 'success',
    message: `${links.length} secure delivery link${links.length === 1 ? '' : 's'} created. Copy them now; raw tokens are not stored.`,
    links,
  };
}

export async function revokeDeliveryLinks(formData: FormData) {
  const orderId = stringValue(formData, 'order_id');

  if (!isUuid(orderId)) {
    redirect('/admin/orders?error=invalid-order');
  }

  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('revoke_book_corner_delivery_links', {
    p_order_id: orderId,
  });

  if (error) {
    redirect(`/admin/orders/${orderId}?error=revoke-links-failed`);
  }

  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?status=links-revoked`);
}

export async function recordDelivery(formData: FormData) {
  const orderId = stringValue(formData, 'order_id');
  const channel = stringValue(formData, 'channel').toUpperCase();
  const recipient = stringValue(formData, 'recipient');
  const note = stringValue(formData, 'delivery_note');

  if (!isUuid(orderId) || !['EMAIL', 'WHATSAPP'].includes(channel) || !recipient) {
    redirect(`/admin/orders/${orderId}?error=invalid-delivery`);
  }

  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('record_book_corner_delivery', {
    p_order_id: orderId,
    p_channel: channel,
    p_recipient: recipient,
    p_note: note || null,
  });

  if (error) {
    redirect(`/admin/orders/${orderId}?error=delivery-failed`);
  }

  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?status=delivered`);
}
