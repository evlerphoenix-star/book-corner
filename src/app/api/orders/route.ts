import { NextResponse } from 'next/server';

import { createServiceRoleClient } from '@/lib/supabase/service-role';

const MAX_BODY_BYTES = 32768;
const MAX_NOTE_LENGTH = 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isPhone(value: string): boolean {
  return /^[0-9 +().-]{7,20}$/.test(value);
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

async function sendOrderNotification(orderReference: string, totalCents: number, paymentMethod: string) {
  const topic = process.env.NTFY_TOPIC?.trim();
  if (!topic) return;

  const endpoint = topic.startsWith('http://') || topic.startsWith('https://')
    ? topic
    : `https://ntfy.sh/${encodeURIComponent(topic)}`;

  const headers: Record<string, string> = {
    Title: `New Book Corner order ${orderReference}`,
    Priority: 'default',
    Tags: 'books,shopping_cart',
  };

  const token = process.env.NTFY_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    await fetch(endpoint, {
      method: 'POST',
      headers,
      body: `${orderReference} â€” R ${(totalCents / 100).toFixed(2)} â€” ${paymentMethod}`,
      cache: 'no-store',
    });
  } catch {
    // Notifications are best-effort and must never block a valid order.
  }
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return badRequest('Content-Type must be application/json.');
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
    return badRequest('Request body is too large.');
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be valid JSON.');
  }

  if (!isRecord(body)) {
    return badRequest('Request body must be a JSON object.');
  }

  const allowedTopLevelKeys = ['requestId', 'paymentMethod', 'customer', 'customerNote', 'items'];
  for (const key of Object.keys(body)) {
    if (!allowedTopLevelKeys.includes(key)) {
      return badRequest('Unexpected payload field.');
    }
  }

  const requestId = body.requestId;
  if (typeof requestId !== 'string' || !isValidUuid(requestId)) {
    return badRequest('requestId must be a valid UUID.');
  }

  const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.toLowerCase() : '';
  if (paymentMethod !== 'eft' && paymentMethod !== 'cash') {
    return badRequest('paymentMethod must be eft or cash.');
  }

  const customer = body.customer;
  if (!isRecord(customer)) {
    return badRequest('customer must be an object.');
  }

  const allowedCustomerKeys = ['name', 'email', 'phone', 'deliveryMethod'];
  for (const key of Object.keys(customer)) {
    if (!allowedCustomerKeys.includes(key)) {
      return badRequest('Unexpected customer field.');
    }
  }

  const name = typeof customer.name === 'string' ? customer.name.trim() : '';
  if (name.length < 1 || name.length > 120) {
    return badRequest('customer.name must be between 1 and 120 characters.');
  }

  const deliveryMethod = typeof customer.deliveryMethod === 'string' ? customer.deliveryMethod.toLowerCase() : '';
  if (deliveryMethod !== 'email' && deliveryMethod !== 'whatsapp') {
    return badRequest('customer.deliveryMethod must be email or whatsapp.');
  }

  const email = typeof customer.email === 'string' ? customer.email.trim() : '';
  if (deliveryMethod === 'email') {
    if (!email) return badRequest('customer.email is required for email delivery.');
    if (!isEmail(email)) return badRequest('customer.email must be a valid email address.');
  } else if (email && !isEmail(email)) {
    return badRequest('customer.email must be a valid email address.');
  }

  const phone = typeof customer.phone === 'string' ? customer.phone.trim() : '';
  if (deliveryMethod === 'whatsapp') {
    if (!phone) return badRequest('customer.phone is required for whatsapp delivery.');
    if (!isPhone(phone)) return badRequest('customer.phone must contain only permitted characters.');
  } else if (phone && !isPhone(phone)) {
    return badRequest('customer.phone must contain only permitted characters.');
  }

  const items = body.items;
  if (!Array.isArray(items)) return badRequest('items must be an array.');
  if (items.length < 1 || items.length > 20) {
    return badRequest('items must contain between 1 and 20 entries.');
  }

  const sanitizedItems: Array<{ book_id: string; quantity: number }> = [];
  const seenBookIds = new Set<string>();

  for (const item of items) {
    if (!isRecord(item)) return badRequest('Each item must be an object.');

    const allowedItemKeys = ['bookId', 'quantity'];
    for (const key of Object.keys(item)) {
      if (!allowedItemKeys.includes(key)) {
        return badRequest('Each item may only contain bookId and quantity.');
      }
    }

    const bookId = item.bookId;
    const quantity = item.quantity;

    if (typeof bookId !== 'string' || !isValidUuid(bookId)) {
      return badRequest('Each item.bookId must be a valid UUID.');
    }
    if (seenBookIds.has(bookId)) return badRequest('Duplicate item bookId values are not allowed.');
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return badRequest('Each item.quantity must be an integer between 1 and 20.');
    }

    seenBookIds.add(bookId);
    sanitizedItems.push({ book_id: bookId, quantity });
  }

  const customerNote = typeof body.customerNote === 'string' ? body.customerNote.trim() : '';
  if (customerNote && customerNote.length > MAX_NOTE_LENGTH) {
    return badRequest('customerNote is too long.');
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('create_book_corner_order', {
    p_checkout_request_id: requestId,
    p_customer_name: name,
    p_customer_email: email || null,
    p_customer_phone: phone || null,
    p_delivery_method: deliveryMethod === 'email' ? 'EMAIL' : 'WHATSAPP',
    p_payment_method: paymentMethod === 'eft' ? 'EFT' : 'CASH',
    p_customer_note: customerNote || null,
    p_items: sanitizedItems,
  });

  if (error) {
    return NextResponse.json({ error: 'Unable to create order at this time.' }, { status: 422 });
  }

  const firstRow = Array.isArray(data) ? data[0] : null;
  if (!firstRow) {
    return NextResponse.json({ error: 'Unable to create order at this time.' }, { status: 422 });
  }

  await sendOrderNotification(firstRow.order_reference, firstRow.total_cents, firstRow.payment_method);

  return NextResponse.json(
    {
      orderReference: firstRow.order_reference,
      paymentReference: firstRow.payment_reference,
      paymentMethod: firstRow.payment_method,
      totalCents: firstRow.total_cents,
      paymentStatus: firstRow.payment_status,
      fulfilmentStatus: firstRow.fulfilment_status,
      createdAt: firstRow.created_at,
    },
    { status: 201 },
  );
}


