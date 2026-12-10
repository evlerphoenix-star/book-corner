'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'tus-js-client';
import { createClient } from '@/lib/supabase/client';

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

function SubmitButton({ label, pending }: { label: string; pending: boolean }) {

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
  const message = state?.fieldErrors?.[name];
  return message ? <p className="mt-1 text-sm text-red-700">{message}</p> : null;
}

export default function BookForm({ book }: { book?: EditableBook }) {
  const router = useRouter();
  const [state, setState] = useState<BookActionState>(initialBookActionState);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [percent, setPercent] = useState(0);
  const inFlight = useRef(false);
  const uploaded = useRef(new Map<File, string>());
  const [selected, setSelected] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const formData = new FormData(event.currentTarget);
    inFlight.current = true;
    setBusy(true);
    setState(initialBookActionState);
    setPercent(0);
    try {
      const client = createClient();
      const { data: { session } } = await client.auth.getSession();
      if (!session) throw new Error('Your session has expired. Please sign in again.');
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) throw new Error('Storage is not configured.');
      const endpoint = new URL(supabaseUrl);
      if (endpoint.hostname.endsWith('.supabase.co')) endpoint.hostname = endpoint.hostname.replace('.supabase.co', '.storage.supabase.co');
      endpoint.pathname = '/storage/v1/upload/resumable';
      const files: { kind: 'cover' | 'pdf' | 'epub'; file: File; ext: string; mime: string }[] = [];
      const types: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', pdf: 'application/pdf', epub: 'application/epub+zip' };
      const errors: Record<string, string> = {};
      for (const kind of ['cover', 'pdf', 'epub'] as const) {
        const input = formData.get(kind + '_file');
        formData.delete(kind + '_file');
        if (!(input instanceof File) || !input.size) continue;
        const ext = input.name.split('.').pop()?.toLowerCase() ?? '';
        const valid = kind === 'cover' ? ['jpg', 'jpeg', 'png', 'webp', 'avif'].includes(ext) : ext === kind;
        if (!valid) { errors[kind + '_file'] = 'Unsupported file type.'; continue; }
        const max = kind === 'cover' ? 10 : 100;
        if (input.size > max * 1024 * 1024) { errors[kind + '_file'] = 'File must be ' + max + ' MB or smaller.'; continue; }
        files.push({ kind, file: input, ext: ext === 'jpeg' ? 'jpg' : ext, mime: types[ext] });
      }
      if (Object.keys(errors).length) { setState({ status: 'error', message: 'Please correct the highlighted files.', fieldErrors: errors }); return; }
      if (formData.get('is_active') === 'on') {
        if (!files.some(f => f.kind === 'cover') && !book?.cover_path) errors.cover_file = 'A published book needs a cover image.';
        if (!files.some(f => f.kind !== 'cover') && !book?.pdf_path && !book?.epub_path) errors.pdf_file = 'A published book needs a PDF or EPUB.';
        if (Object.keys(errors).length) { setState({ status: 'error', message: 'Please correct the highlighted files.', fieldErrors: errors }); return; }
      }
      const total = files.reduce((sum, item) => sum + item.file.size, 0);
      let completed = 0;
      for (const item of files) {
        setProgress('Uploading ' + item.kind.toUpperCase() + '...');
        const previous = uploaded.current.get(item.file);
        const path = previous ?? ('uploads/' + crypto.randomUUID() + '.' + item.ext);
        if (!previous) {
          await new Promise<void>((resolve, reject) => {
            const upload = new Upload(item.file, {
              endpoint: endpoint.toString(),
              retryDelays: [0, 1000, 3000, 5000, 10000],
              headers: { authorization: 'Bearer ' + session.access_token, apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '' },
              uploadDataDuringCreation: true,
              removeFingerprintOnSuccess: true,
              chunkSize: 6 * 1024 * 1024,
              metadata: { bucketName: item.kind === 'cover' ? 'book-covers' : 'book-files', objectName: path, contentType: item.mime, cacheControl: '3600' },
              onError: () => reject(new Error(item.kind.toUpperCase() + ' upload failed. Check your connection and storage size limit, then retry.')),
              onProgress: (bytes) => setPercent(Math.round((completed + bytes) / total * 100)),
              onSuccess: () => resolve(),
            });
            upload.start();
          });
          uploaded.current.set(item.file, path);
        }
        formData.set(item.kind + '_path', path);
        completed += item.file.size;
        setPercent(total ? Math.round(completed / total * 100) : 100);
      }
      setProgress('Saving book details...');
      const result = book ? await updateBook(book.id, initialBookActionState, formData) : await createBook(initialBookActionState, formData);
      if (!result) throw new Error('No response received. Check the book catalogue before retrying.');
      if (result.status === 'success') {
        router.push('/admin/books?status=' + result.message);
        router.refresh();
      } else setState(result);
    } catch (error) {
      setState({ status: 'error', message: error instanceof Error ? error.message : 'Unable to save the book. Please retry.' });
    } finally {
      setBusy(false);
      setProgress('');
      inFlight.current = false;
    }
  }
  const price = book ? (book.price_cents / 100).toFixed(2) : '49.50';

  return (
    <form onSubmit={submit} className="space-y-8">
      <fieldset disabled={busy} className="space-y-8">
      {state?.status === 'error' ? (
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
            onChange={(event) => setSelected(old => ({ ...old, cover: event.target.files?.[0]?.name ?? '' }))}
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-white"
          />
          <p className="mt-2 break-all text-xs text-stone-500">
            {selected.cover ? 'Selected: ' + selected.cover : book?.cover_path ? `Current: ${book.cover_path}` : 'No cover uploaded yet.'}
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
            onChange={(event) => setSelected(old => ({ ...old, pdf: event.target.files?.[0]?.name ?? '' }))}
            accept="application/pdf,.pdf"
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-white"
          />
          <p className="mt-2 break-all text-xs text-stone-500">
            {selected.pdf ? 'Selected: ' + selected.pdf : book?.pdf_path ? `Current: ${book.pdf_path}` : 'No PDF uploaded yet.'}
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
            onChange={(event) => setSelected(old => ({ ...old, epub: event.target.files?.[0]?.name ?? '' }))}
            accept="application/epub+zip,.epub"
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-white"
          />
          <p className="mt-2 break-all text-xs text-stone-500">
            {selected.epub ? 'Selected: ' + selected.epub : book?.epub_path ? `Current: ${book.epub_path}` : 'No EPUB uploaded yet.'}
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

      {busy && <div role="status" aria-live="polite" className="rounded-lg bg-amber-50 p-4 text-sm text-stone-800"><p>{progress}</p><progress className="mt-2 w-full" max={100} value={percent} /><p>{percent}%</p></div>}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={busy} label={book ? 'Save changes' : 'Create book'} />
        <Link
          href="/admin/books"
          className="rounded-lg border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-100"
        >
          Cancel
        </Link>
      </div>
      </fieldset>
    </form>
  );
}
