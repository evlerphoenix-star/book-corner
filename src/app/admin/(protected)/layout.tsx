import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { createClient } from '@/lib/supabase/server';

import { signOut } from './actions';

export const dynamic = 'force-dynamic';

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login?error=session-required');
  }

  const { data: administrator } = await supabase
    .from('admin_users')
    .select('display_name')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!administrator) {
    redirect('/admin/login?error=not-authorised');
  }

  const displayName = administrator.display_name || user.email || 'Administrator';

  return (
    <div className="min-h-screen bg-stone-100 text-stone-950 lg:flex">
      <aside className="border-b border-stone-800 bg-stone-950 text-stone-100 lg:min-h-screen lg:w-72 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-5 lg:block lg:px-6 lg:py-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-400">
              Book Corner
            </p>
            <h1 className="mt-1 text-xl font-bold">Administration</h1>
          </div>
          <Link href="/" className="text-sm text-stone-400 hover:text-amber-300 lg:hidden">
            Store
          </Link>
        </div>

        <nav className="grid grid-cols-3 gap-2 border-t border-stone-800 px-4 py-4 text-sm lg:block lg:space-y-2 lg:px-5">
          <Link href="/admin" className="rounded-lg px-3 py-2 hover:bg-stone-800">
            Dashboard
          </Link>
          <span className="cursor-not-allowed rounded-lg px-3 py-2 text-stone-600" title="Coming next">
            Books
          </span>
          <span className="cursor-not-allowed rounded-lg px-3 py-2 text-stone-600" title="Coming next">
            Orders
          </span>
        </nav>

        <div className="border-t border-stone-800 px-5 py-4 lg:absolute lg:bottom-0 lg:w-72">
          <p className="truncate text-sm font-medium text-stone-200">{displayName}</p>
          <p className="truncate text-xs text-stone-500">{user.email}</p>
          <form action={signOut} className="mt-3">
            <button
              type="submit"
              className="w-full rounded-lg border border-stone-700 px-3 py-2 text-sm text-stone-300 transition hover:border-amber-700 hover:text-amber-300"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-5 sm:p-8 lg:p-10">{children}</main>
    </div>
  );
}
