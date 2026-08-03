'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AdminSidebarNav() {
  const pathname = usePathname();
  const isBooksPage = pathname?.startsWith('/admin/books');
  const isDashboardPage = pathname === '/admin';

  return (
    <nav className="grid grid-cols-3 gap-2 border-t border-stone-800 px-4 py-4 text-sm lg:block lg:space-y-2 lg:px-5">
      <Link
        href="/admin"
        className={`rounded-lg px-3 py-2 transition ${isDashboardPage ? 'bg-stone-800 text-amber-300' : 'hover:bg-stone-800'}`}
      >
        Dashboard
      </Link>
      <Link
        href="/admin/books"
        className={`rounded-lg px-3 py-2 transition ${isBooksPage ? 'bg-stone-800 text-amber-300' : 'hover:bg-stone-800'}`}
      >
        Books
      </Link>
      <span className="cursor-not-allowed rounded-lg px-3 py-2 text-stone-600" title="Coming next">
        Orders
      </span>
    </nav>
  );
}
