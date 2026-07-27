import { NextResponse } from 'next/server';

/**
 * Temporary security lock.
 *
 * The previous route accepted unauthenticated uploads and wrote paid book files
 * into public/ on the local filesystem. That is unsafe and is not persistent on
 * Vercel. A secure Supabase Storage implementation will replace this endpoint.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'Book uploads are temporarily disabled while secure admin storage is being implemented.',
    },
    {
      status: 503,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
