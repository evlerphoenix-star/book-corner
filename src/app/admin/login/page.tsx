import Link from 'next/link';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

import { login } from './actions';

export const dynamic = 'force-dynamic';

const errorMessages: Record<string, string> = {
  'missing-details': 'Enter both your email address and password.',
  'invalid-login': 'The email address or password is incorrect.',
  'not-authorised': 'This account is not authorised for Book Corner administration.',
  'session-required': 'Please sign in to open the administrator area.',
};

type LoginPageProps = {
  searchParams?: {
    error?: string;
  };
};

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: administrator } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (administrator) {
      redirect('/admin');
    }
  }

  const errorCode = searchParams?.error ?? '';
  const errorMessage = errorMessages[errorCode];

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-950 px-4 py-12 text-stone-100">
      <section className="w-full max-w-md rounded-2xl border border-amber-900/50 bg-stone-900 p-6 shadow-2xl shadow-black/40 sm:p-8">
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-400">
            Book Corner
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Administrator login</h1>
          <p className="mt-3 text-sm leading-6 text-stone-400">
            Restricted access for authorised Book Corner administrators only.
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-900/70 bg-red-950/60 px-4 py-3 text-sm text-red-200"
          >
            {errorMessage}
          </div>
        ) : null}

        <form action={login} className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium text-stone-200">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-stone-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-stone-200">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-stone-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-amber-600 px-4 py-2.5 font-semibold text-white transition hover:bg-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-stone-900"
          >
            Sign in
          </button>
        </form>

        <div className="mt-7 border-t border-stone-800 pt-5 text-center">
          <Link href="/" className="text-sm text-stone-400 transition hover:text-amber-300">
            Return to the bookstore
          </Link>
        </div>
      </section>
    </main>
  );
}
