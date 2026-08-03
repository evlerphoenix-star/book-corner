import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    {
      error: 'This legacy checkout endpoint has been retired. Use the secure order endpoint.',
    },
    { status: 410 },
  );
}
