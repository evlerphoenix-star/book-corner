'use client';

import Link from 'next/link';
import { useFormState, useFormStatus } from 'react-dom';

import {
  createBook,
  type BookActionState,
  updateBook,
} from './actions';

const initialBookActionState: BookActionState = {
  status: 'idle',
  message: '',
};

export type EditableBook = {
  id: string;
  slug: string;
  title: string;
  author: string;
  short_description: string;
  long_description: string;
  price_cents: number;
  cover_path: string | null;
  pdf_path: string | null;
  epub_path: string | null;
  is_active: boolean;
  sort_order: number;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-amber-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-amber-500 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? 'Saving…' : label}
    </button>
  );
}

function FieldError({ state, name }: { state: BookActionState; name: string }) {
  const message = state.fieldErrors?.[name];
  return message ? <p className="mt-1 text-sm text-red-700">{message}</p> : null;
}

export default function BookForm({ book }: { book?: EditableBook }) {
  const action = book ? updateBook.bind(null, book.id) : createBook;
  const [state, formAction] = useFormState(action, initialBookActionState);
  const price = book ? (book.price_cents / 100).toFixed(2) : '49.50';

  return (
    <form action={formAction} encType="multipart/form-data" className="space-y-8">
      {state.status === 'error' ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {state.message}
        </div>
      ) : null}

      <section className="grid gap-6 rounded-xl border border-stone-300 bg-white p-5 shadow-sm md:grid-cols-2">
        <div>
          <label htmlFor="title" className="text-sm font-semibold text-stone-800">
            Book title
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            maxLength={180}
            defaultValue={book?.title ?? ''}
            className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
          />
          <FieldError state={state} name="title" />
        </div>

        <div>
          <label htmlFor="author" className="text-sm font-semibold text-stone-800">
            Author
          </label>
          <input
            id="author"
            name="author"
            type="text"
            required
            maxLength={180}
            defaultValue={book?.author ?? ''}
            className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
          />
          <FieldError state={state} name="author" />
        </div>

        <div>
          <label htmlFor="slug" className="text-sm font-semibold text-stone-800">
            URL slug
          </label>
          <input
            id="slug"
            name="slug"
            type="text"
            maxLength={180}
            defaultValue={book?.slug ?? ''}
            placeholder="Leave blank to create it from the title"
            className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-mono text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
          />
          <p className="mt-1 text-xs text-stone-500">Lowercase letters, numbers and hyphens only.</p>
          <FieldError state={state} name="slug" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="price" className="text-sm font-semibold text-stone-800">
              Price (R)
            </label>
            <input
              id="price"
              name="price"
              type="text"
              inputMode="decimal"
              required
              defaultValue={price}
              className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
            />
            <FieldError state={state} name="price" />
          </div>
          <div>
            <label htmlFor="sort_order" className="text-sm font-semibold text-stone-800">
              Sort order
            </label>
            <input
              id="sort_order"
              name="sort_order"
              type="number"
              step="1"
              defaultValue={book?.sort_order ?? 0}
              className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
            />
            <FieldError state={state} name="sort_order" />
          </div>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="short_description" className="text-sm font-semibold text-stone-800">
            Short description
          </label>
          <textarea
            id="short_description"
            name="short_description"
            rows={3}
            maxLength={500}
            defaultValue={book?.short_description ?? ''}
            className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
          />
          <p className="mt-1 text-xs text-stone-500">Used on the shelf and in compact previews.</p>
          <FieldError state={state} name="short_description" />
        </div>

        <div className="md:col-span-2">
          <label htmlFor="long_description" className="text-sm font-semibold text-stone-800">
            Full description
          </label>
          <textarea
            id="long_description"
            name="long_description"
            rows={8}
            maxLength={15000}
            defaultValue={book?.long_description ?? ''}
            className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2.5 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"
          />
          <FieldError state={state} name="long_description" />
        </div>
      </section>

      <section className="grid gap-6 rounded-xl border border-stone-300 bg-white p-5 shadow-sm lg:grid-cols-3">
        <div>
          <label htmlFor="cover_file" className="text-sm font-semibold text-stone-800">
            Cover image
          </label>
          <input
            id="cover_file"
            name="cover_file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-white"
          />
          <p className="mt-2 break-all text-xs text-stone-500">
            {book?.cover_path ? `Current: ${book.cover_path}` : 'No cover uploaded yet.'}
          </p>
          <FieldError state={state} name="cover_file" />
        </div>

        <div>
          <label htmlFor="pdf_file" className="text-sm font-semibold text-stone-800">
            PDF file
          </label>
          <input
            id="pdf_file"
            name="pdf_file"
            type="file"
            accept="application/pdf,.pdf"
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-white"
          />
          <p className="mt-2 break-all text-xs text-stone-500">
            {book?.pdf_path ? `Current: ${book.pdf_path}` : 'No PDF uploaded yet.'}
          </p>
          <FieldError state={state} name="pdf_file" />
        </div>

        <div>
          <label htmlFor="epub_file" className="text-sm font-semibold text-stone-800">
            EPUB file
          </label>
          <input
            id="epub_file"
            name="epub_file"
            type="file"
            accept="application/epub+zip,.epub"
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-white"
          />
          <p className="mt-2 break-all text-xs text-stone-500">
            {book?.epub_path ? `Current: ${book.epub_path}` : 'No EPUB uploaded yet.'}
          </p>
          <FieldError state={state} name="epub_file" />
        </div>

        {book ? (
          <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900 lg:col-span-3">
            Replacing a file does not destroy the previous version. Old files are retained for
            rollback and can later be reviewed through a controlled archive process.
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-stone-300 bg-white p-5 shadow-sm">
        <label className="flex items-start gap-3">
          <input
            name="is_active"
            type="checkbox"
            defaultChecked={book?.is_active ?? false}
            className="mt-1 h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
          />
          <span>
            <span className="block text-sm font-semibold text-stone-900">Publish this book</span>
            <span className="mt-1 block text-sm leading-6 text-stone-600">
              Published books require a cover plus at least one PDF or EPUB file. Leave this
              unticked to save an incomplete draft safely.
            </span>
          </span>
        </label>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton label={book ? 'Save changes' : 'Create book'} />
        <Link
          href="/admin/books"
          className="rounded-lg border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-100"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
