'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AdminSidebarNav() {
  const pathname = usePathname();
  const isBooksPage = pathname?.startsWith('/admin/books');
  const isDashboardPage = pathname === '/admin';
  const isOrdersPage = pathname?.startsWith('/admin/orders');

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
      <Link
        href="/admin/orders"
        className={`rounded-lg px-3 py-2 transition ${isOrdersPage ? 'bg-stone-800 text-amber-300' : 'hover:bg-stone-800'}`}
      >
        Orders
      </Link>
    </nav>
  );
}
