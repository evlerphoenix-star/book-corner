'use client';

import { useFormStatus } from 'react-dom';

export type BookFormErrors = Record<string, string>;

interface BookRecordShape {
  id?: string;
  title?: string | null;
  author?: string | null;
  slug?: string | null;
  short_description?: string | null;
  long_description?: string | null;
  price_cents?: number | null;
  currency_code?: string | null;
  sort_order?: number | null;
  is_active?: boolean | null;
  cover_path?: string | null;
  pdf_path?: string | null;
  epub_path?: string | null;
}

interface AdminBookFormProps {
  action: (formData: FormData) => Promise<void>;
  mode: 'create' | 'edit';
  book?: BookRecordShape;
  message?: string;
  errors?: BookFormErrors;
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="inline-flex items-center justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-stone-400"
    >
      {pending ? 'Saving…' : label}
    </button>
  );
}

function formatPriceCents(value?: number | null) {
  if (typeof value !== 'number') {
    return '';
  }

  return (value / 100).toFixed(2);
}

export function AdminBookForm({ action, mode, book, message, errors = {} }: AdminBookFormProps) {
  return (
    <form action={action} className="space-y-6">
      {mode === 'edit' ? <input type="hidden" name="book_id" value={book?.id ?? ''} /> : null}

      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          {message}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
          <div>
            <label htmlFor="title" className="mb-2 block text-sm font-semibold text-stone-800">
              Title
            </label>
            <input
              id="title"
              name="title"
              defaultValue={book?.title ?? ''}
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
            />
            {errors.title ? <p className="mt-2 text-sm text-red-700">{errors.title}</p> : null}
          </div>

          <div>
            <label htmlFor="author" className="mb-2 block text-sm font-semibold text-stone-800">
              Author
            </label>
            <input
              id="author"
              name="author"
              defaultValue={book?.author ?? ''}
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
            />
            {errors.author ? <p className="mt-2 text-sm text-red-700">{errors.author}</p> : null}
          </div>

          <div>
            <label htmlFor="slug" className="mb-2 block text-sm font-semibold text-stone-800">
              Slug
            </label>
            <input
              id="slug"
              name="slug"
              defaultValue={book?.slug ?? ''}
              placeholder="my-book-title"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
            />
            <p className="mt-2 text-sm text-stone-500">
              Leave blank to auto-suggest a slug from the title.
            </p>
            {errors.slug ? <p className="mt-2 text-sm text-red-700">{errors.slug}</p> : null}
          </div>

          <div>
            <label htmlFor="short_description" className="mb-2 block text-sm font-semibold text-stone-800">
              Short description
            </label>
            <textarea
              id="short_description"
              name="short_description"
              rows={3}
              defaultValue={book?.short_description ?? ''}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
            />
            {errors.short_description ? (
              <p className="mt-2 text-sm text-red-700">{errors.short_description}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="long_description" className="mb-2 block text-sm font-semibold text-stone-800">
              Long description
            </label>
            <textarea
              id="long_description"
              name="long_description"
              rows={6}
              defaultValue={book?.long_description ?? ''}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
            />
            {errors.long_description ? (
              <p className="mt-2 text-sm text-red-700">{errors.long_description}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-5 rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="price_rands" className="mb-2 block text-sm font-semibold text-stone-800">
                Price (R)
              </label>
              <input
                id="price_rands"
                name="price_rands"
                type="text"
                inputMode="decimal"
                defaultValue={formatPriceCents(book?.price_cents)}
                placeholder="19.95"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
              />
              {errors.price_rands ? <p className="mt-2 text-sm text-red-700">{errors.price_rands}</p> : null}
            </div>

            <div>
              <label htmlFor="currency_code" className="mb-2 block text-sm font-semibold text-stone-800">
                Currency code
              </label>
              <input
                id="currency_code"
                name="currency_code"
                defaultValue={book?.currency_code ?? 'ZAR'}
                maxLength={3}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase outline-none ring-0 focus:border-amber-500"
              />
              {errors.currency_code ? (
                <p className="mt-2 text-sm text-red-700">{errors.currency_code}</p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sort_order" className="mb-2 block text-sm font-semibold text-stone-800">
                Sort order
              </label>
              <input
                id="sort_order"
                name="sort_order"
                type="number"
                defaultValue={book?.sort_order ?? 0}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none ring-0 focus:border-amber-500"
              />
              {errors.sort_order ? <p className="mt-2 text-sm text-red-700">{errors.sort_order}</p> : null}
            </div>

            <div className="rounded-lg border border-stone-300 bg-stone-50 p-3">
              <label htmlFor="is_active" className="flex items-center gap-3 text-sm font-semibold text-stone-800">
                <input
                  id="is_active"
                  name="is_active"
                  type="checkbox"
                  defaultChecked={Boolean(book?.is_active)}
                  className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                />
                Publish as active book
              </label>
              <p className="mt-2 text-sm text-stone-500">
                Active books require a cover image and at least one paid file.
              </p>
              {errors.is_active ? <p className="mt-2 text-sm text-red-700">{errors.is_active}</p> : null}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-stone-300 bg-stone-50 p-4">
            <div>
              <label htmlFor="cover_image" className="mb-2 block text-sm font-semibold text-stone-800">
                Cover image
              </label>
              <input
                id="cover_image"
                name="cover_image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="w-full text-sm"
              />
              <p className="mt-2 text-sm text-stone-500">
                JPG, PNG or WebP up to 5 MB. Leave blank to keep the existing cover.
              </p>
              {mode === 'edit' && book?.cover_path ? (
                <p className="mt-2 text-sm text-emerald-700">A cover is already attached.</p>
              ) : null}
              {errors.cover_image ? <p className="mt-2 text-sm text-red-700">{errors.cover_image}</p> : null}
            </div>

            <div>
              <label htmlFor="pdf_file" className="mb-2 block text-sm font-semibold text-stone-800">
                PDF file
              </label>
              <input
                id="pdf_file"
                name="pdf_file"
                type="file"
                accept="application/pdf"
                className="w-full text-sm"
              />
              <p className="mt-2 text-sm text-stone-500">
                PDF up to 100 MB. Leave blank to keep the existing file.
              </p>
              {mode === 'edit' && book?.pdf_path ? (
                <p className="mt-2 text-sm text-emerald-700">A PDF is already attached.</p>
              ) : null}
              {errors.pdf_file ? <p className="mt-2 text-sm text-red-700">{errors.pdf_file}</p> : null}
            </div>

            <div>
              <label htmlFor="epub_file" className="mb-2 block text-sm font-semibold text-stone-800">
                EPUB file
              </label>
              <input
                id="epub_file"
                name="epub_file"
                type="file"
                accept="application/epub+zip"
                className="w-full text-sm"
              />
              <p className="mt-2 text-sm text-stone-500">
                EPUB up to 100 MB. Leave blank to keep the existing file.
              </p>
              {mode === 'edit' && book?.epub_path ? (
                <p className="mt-2 text-sm text-emerald-700">An EPUB is already attached.</p>
              ) : null}
              {errors.epub_file ? <p className="mt-2 text-sm text-red-700">{errors.epub_file}</p> : null}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-stone-300 pt-4">
        <SubmitButton label={mode === 'edit' ? 'Save changes' : 'Create book'} />
        <a href="/admin/books" className="text-sm font-medium text-stone-700 hover:text-stone-950">
          Cancel
        </a>
      </div>
    </form>
  );
}
