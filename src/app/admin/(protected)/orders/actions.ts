'use server';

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

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export async function transitionOrder(formData: FormData) {
  const orderId = stringValue(formData, 'order_id');
  const action = stringValue(formData, 'action').toUpperCase();

  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !ALLOWED_ACTIONS.has(action)) {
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

  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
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
