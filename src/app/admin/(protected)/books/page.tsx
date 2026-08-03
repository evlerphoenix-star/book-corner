import Link from 'next/link';

import { createClient } from '@/lib/supabase/server';

import { setBookPublished } from './actions';

export const dynamic = 'force-dynamic';

type BookRow = {
  id: string;
  title: string;
  author: string;
  slug: string;
  short_description: string;
  price_cents: number;
  cover_path: string | null;
  pdf_path: string | null;
  epub_path: string | null;
  is_active: boolean;
  sort_order: number;
  updated_at: string;
};

const statusMessages: Record<string, string> = {
  created: 'Book created successfully.',
  updated: 'Book updated successfully.',
  published: 'Book published successfully.',
  unpublished: 'Book moved back to draft.',
  incomplete: 'That book cannot be published until it has a cover and a PDF or EPUB file.',
  'not-found': 'The requested book could not be found.',
};

function formatPrice(priceCents: number) {
  return new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR',
  }).format(priceCents / 100);
}

export default async function AdminBooksPage({
  searchParams,
}: {
  searchParams?: { status?: string };
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('books')
    .select(
      'id, title, author, slug, short_description, price_cents, cover_path, pdf_path, epub_path, is_active, sort_order, updated_at',
    )
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  const books = (data ?? []) as BookRow[];
  const message = searchParams?.status ? statusMessages[searchParams.status] : undefined;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 border-b border-stone-300 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
            Catalogue management
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Books</h2>
          <p className="mt-2 text-sm text-stone-600">
            Add books, upload private files, set prices and control what appears in the shop.
          </p>
        </div>
        <Link
          href="/admin/books/new"
          className="rounded-lg bg-amber-600 px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-amber-500"
        >
          Add a book
        </Link>
      </div>

      {message ? (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          {message}
        </div>
      ) : null}

      {error ? (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          The book list could not be loaded: {error.message}
        </div>
      ) : null}

      {books.length === 0 && !error ? (
        <section className="mt-8 rounded-xl border border-dashed border-stone-400 bg-white p-10 text-center">
          <h3 className="text-xl font-semibold">No books yet</h3>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-stone-600">
            Create the first draft here. A book remains hidden from customers until it has a cover,
            at least one paid file, and the Publish option is enabled.
          </p>
          <Link
            href="/admin/books/new"
            className="mt-5 inline-flex rounded-lg bg-stone-950 px-5 py-3 text-sm font-semibold text-white hover:bg-stone-800"
          >
            Create first book
          </Link>
        </section>
      ) : null}

      <section className="mt-8 space-y-4">
        {books.map((book) => {
          const publicCover = book.cover_path
            ? supabase.storage.from('book-covers').getPublicUrl(book.cover_path).data.publicUrl
            : null;
          const complete = Boolean(book.cover_path && (book.pdf_path || book.epub_path));

          return (
            <article
              key={book.id}
              className="grid gap-5 rounded-xl border border-stone-300 bg-white p-5 shadow-sm md:grid-cols-[110px_minmax(0,1fr)_auto] md:items-center"
            >
              <div
                className="aspect-[2/3] overflow-hidden rounded-lg border border-stone-200 bg-stone-100 bg-cover bg-center"
                style={publicCover ? { backgroundImage: `url(${publicCover})` } : undefined}
                aria-label={publicCover ? `${book.title} cover` : 'No cover uploaded'}
              >
                {!publicCover ? (
                  <div className="flex h-full items-center justify-center p-3 text-center text-xs text-stone-500">
                    No cover
                  </div>
                ) : null}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-bold text-stone-950">{book.title}</h3>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      book.is_active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {book.is_active ? 'Published' : 'Draft'}
                  </span>
                  {!complete ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                      Incomplete
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-stone-600">{book.author}</p>
                <p className="mt-3 line-clamp-2 text-sm leading-6 text-stone-600">
                  {book.short_description || 'No short description added yet.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-stone-500">
                  <span>{formatPrice(book.price_cents)}</span>
                  <span>Sort: {book.sort_order}</span>
                  <span>{book.pdf_path ? 'PDF ready' : 'No PDF'}</span>
                  <span>{book.epub_path ? 'EPUB ready' : 'No EPUB'}</span>
                  <span className="font-mono">/{book.slug}</span>
                </div>
              </div>

              <div className="flex flex-row gap-2 md:flex-col">
                <Link
                  href={`/admin/books/${book.id}/edit`}
                  className="rounded-lg border border-stone-300 px-4 py-2 text-center text-sm font-semibold text-stone-800 hover:bg-stone-100"
                >
                  Edit
                </Link>
                <form action={setBookPublished}>
                  <input type="hidden" name="book_id" value={book.id} />
                  <input type="hidden" name="publish" value={book.is_active ? 'false' : 'true'} />
                  <button
                    type="submit"
                    className="w-full rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={!book.is_active && !complete}
                    title={!book.is_active && !complete ? 'Add a cover and paid file before publishing' : undefined}
                  >
                    {book.is_active ? 'Unpublish' : 'Publish'}
                  </button>
                </form>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
