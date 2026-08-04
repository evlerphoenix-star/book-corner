export const revalidate = 0;
import { createHash } from 'node:crypto';

import { NextResponse } from 'next/server';

import { createServiceRoleClient } from '@/lib/supabase/service-role';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface ConsumedDeliveryRow {
  storage_path: string;
  download_name: string;
  format: 'PDF' | 'EPUB';
  order_reference: string;
  title: string;
}

function errorPage(status: number, title: string, message: string) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>${title} | Book Corner</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #120d0b; color: #292524; font-family: system-ui, sans-serif; padding: 24px; }
    main { width: min(560px, 100%); background: #fafaf9; border: 1px solid #92400e; border-radius: 24px; overflow: hidden; box-shadow: 0 30px 80px rgba(0,0,0,.4); }
    header { padding: 28px 32px; background: linear-gradient(120deg, #3f1d12, #6b3019); color: #fff; }
    section { padding: 32px; }
    h1 { margin: 0; font-family: Georgia, serif; font-size: 32px; }
    p { line-height: 1.7; color: #57534e; }
    a { display: inline-block; margin-top: 12px; color: #92400e; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <header><h1>${title}</h1></header>
    <section><p>${message}</p><a href="/">Return to Book Corner</a></section>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export async function GET(_request: Request, { params }: { params: { token: string } }) {
  const token = params.token?.trim().toLowerCase();

  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    return errorPage(404, 'Link not found', 'This Book Corner delivery link is invalid.');
  }

  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
  const service = createServiceRoleClient();

  const { data, error } = await service
    .rpc('consume_book_corner_delivery_token', { p_token_hash: tokenHash })
    .maybeSingle();

  if (error || !data) {
    return errorPage(
      410,
      'Link unavailable',
      'This secure link has expired, was revoked, reached its download limit, or the order is no longer eligible for delivery.',
    );
  }

  const delivery = data as ConsumedDeliveryRow;
  const { data: signed, error: signError } = await service.storage
    .from('book-files')
    .createSignedUrl(delivery.storage_path, 300, { download: delivery.download_name });

  if (signError || !signed?.signedUrl) {
    return errorPage(503, 'Download temporarily unavailable', 'The private file could not be prepared. Please ask Book Corner for a fresh link.');
  }

  const response = NextResponse.redirect(signed.signedUrl, 302);
  response.headers.set('Cache-Control', 'no-store, max-age=0');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

