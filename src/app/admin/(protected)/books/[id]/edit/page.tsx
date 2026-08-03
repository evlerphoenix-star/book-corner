import Link from 'next/link';
import { notFound } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

import BookForm, { type EditableBook } from '../../BookForm';

export const dynamic = 'force-dynamic';

export default async function EditBookPage({ params }: { params: { id: string } }) {
  const supabase = await createClient();
  const { data: book, error } = await supabase
    .from('books')
    .select(
      'id, slug, title, author, short_description, long_description, price_cents, cover_path, pdf_path, epub_path, is_active, sort_order',
    )
    .eq('id', params.id)
    .maybeSingle();

  if (error || !book) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/books" className="text-sm font-medium text-amber-700 hover:text-amber-600">
        ← Back to books
      </Link>
      <div className="mt-5 border-b border-stone-300 pb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">Catalogue entry</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight">Edit {book.title}</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Update details or replace files. Previous files remain retained for rollback.
        </p>
      </div>
      <div className="mt-8">
        <BookForm book={book as EditableBook} />
      </div>
    </div>
  );
}
