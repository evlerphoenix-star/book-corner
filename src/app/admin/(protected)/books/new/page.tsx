import Link from 'next/link';

import BookForm from '../BookForm';

export const dynamic = 'force-dynamic';

export default function NewBookPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/books" className="text-sm font-medium text-amber-700 hover:text-amber-600">
        ← Back to books
      </Link>
      <div className="mt-5 border-b border-stone-300 pb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">New title</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight">Add a book</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Save an incomplete draft first, or upload the cover and paid file now and publish it.
        </p>
      </div>
      <div className="mt-8">
        <BookForm />
      </div>
    </div>
  );
}
