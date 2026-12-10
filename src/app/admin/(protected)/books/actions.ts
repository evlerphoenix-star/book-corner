'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

export type BookActionState = {
  status: 'idle' | 'error' | 'success';
  message: string;
  fieldErrors?: Record<string, string>;
};

type ExistingBookFiles = {
  cover_path: string | null;
  pdf_path: string | null;
  epub_path: string | null;
};

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function normaliseSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function parsePriceToCents(value: string): number | null {
  const normalised = value.replace(',', '.');

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalised)) {
    return null;
  }

  const [randPart, centPart = ''] = normalised.split('.');
  const cents = Number(randPart) * 100 + Number(centPart.padEnd(2, '0'));

  return Number.isSafeInteger(cents) ? cents : null;
}

function parseSortOrder(value: string): number | null {
  if (!/^-?\d+$/.test(value || '0')) {
    return null;
  }

  const parsed = Number(value || '0');
  return Number.isSafeInteger(parsed) ? parsed : null;
}

async function requireAdministrator() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login?error=session-required');
  }

  const { data: administrator } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!administrator) {
    redirect('/admin/login?error=not-authorised');
  }

  return supabase;
}

// Only called after the server-side administrator check. Verify storage metadata,
 // never trust a browser-supplied path or size. No paid file is made public.
async function verifyUploadedPath(path: string, kind: 'cover' | 'pdf' | 'epub') {
  if (!path) return null;
  const extensions = kind === 'cover' ? '(jpg|png|webp|avif)' : kind;
  const pattern = new RegExp('^uploads/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.' + extensions + '$');
  if (!pattern.test(path)) return 'Invalid uploaded file reference.';
  const bucket = kind === 'cover' ? 'book-covers' : 'book-files';
  const { data, error } = await createServiceRoleClient().storage.from(bucket).info(path);
  if (error || !data) return 'File could not be verified in storage. Please upload it again.';
  const limit = (kind === 'cover' ? 10 : 100) * 1024 * 1024;
  if (typeof data.size !== 'number' || !Number.isFinite(data.size) || data.size <= 0 || data.size > limit) return 'Uploaded file size is invalid.';
  const expected = kind === 'cover' ? ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] : [kind === 'pdf' ? 'application/pdf' : 'application/epub+zip'];
  if (!expected.includes(data.contentType ?? '')) return 'Uploaded file type is invalid.';
  return null;
}

async function verifyUploads(values: { coverFile: string; pdfFile: string; epubFile: string }): Promise<BookActionState | null> {
  const fieldErrors: Record<string, string> = {};
  for (const kind of ['cover', 'pdf', 'epub'] as const) {
    const error = await verifyUploadedPath(values[`${kind}File`], kind);
    if (error) fieldErrors[`${kind}_file`] = error;
  }
  return Object.keys(fieldErrors).length ? { status: 'error', message: 'Please check the uploaded files.', fieldErrors } : null;
}

function validateBookInput(formData: FormData, existingFiles?: ExistingBookFiles) {
  const title = textValue(formData, 'title');
  const author = textValue(formData, 'author');
  const requestedSlug = textValue(formData, 'slug');
  const slug = normaliseSlug(requestedSlug || title);
  const shortDescription = textValue(formData, 'short_description');
  const longDescription = textValue(formData, 'long_description');
  const priceCents = parsePriceToCents(textValue(formData, 'price'));
  const sortOrder = parseSortOrder(textValue(formData, 'sort_order'));
  const isActive = formData.get('is_active') === 'on';

  const coverFile = textValue(formData, 'cover_path');
  const pdfFile = textValue(formData, 'pdf_path');
  const epubFile = textValue(formData, 'epub_path');

  const fieldErrors: Record<string, string> = {};

  if (!title) fieldErrors.title = 'A title is required.';
  if (title.length > 180) fieldErrors.title = 'The title must be 180 characters or fewer.';
  if (!author) fieldErrors.author = 'An author name is required.';
  if (author.length > 180) fieldErrors.author = 'The author name must be 180 characters or fewer.';
  if (!slug) fieldErrors.slug = 'A valid URL slug is required.';
  if (slug.length > 180) fieldErrors.slug = 'The slug must be 180 characters or fewer.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    fieldErrors.slug = 'Use lowercase letters, numbers and single hyphens only.';
  }
  if (shortDescription.length > 500) {
    fieldErrors.short_description = 'The short description must be 500 characters or fewer.';
  }
  if (longDescription.length > 15000) {
    fieldErrors.long_description = 'The long description must be 15,000 characters or fewer.';
  }
  if (priceCents === null) {
    fieldErrors.price = 'Enter a valid rand amount, for example 49.50.';
  }
  if (sortOrder === null) {
    fieldErrors.sort_order = 'Sort order must be a whole number.';
  }

  const resultingCover = Boolean(coverFile || existingFiles?.cover_path);
  const resultingPaidFile = Boolean(
    pdfFile || epubFile || existingFiles?.pdf_path || existingFiles?.epub_path,
  );

  if (isActive && !resultingCover) {
    fieldErrors.cover_file = 'A published book needs a cover image.';
  }

  if (isActive && !resultingPaidFile) {
    fieldErrors.pdf_file = 'A published book needs at least one PDF or EPUB file.';
  }

  return {
    values: {
      title,
      author,
      slug,
      shortDescription,
      longDescription,
      priceCents,
      sortOrder,
      isActive,
      coverFile,
      pdfFile,
      epubFile,
    },
    fieldErrors,
  };
}

export async function createBook(
  _previousState: BookActionState,
  formData: FormData,
): Promise<BookActionState> {
  const supabase = await requireAdministrator();
  const { values, fieldErrors } = validateBookInput(formData);

  if (Object.keys(fieldErrors).length > 0 || values.priceCents === null || values.sortOrder === null) {
    return {
      status: 'error',
      message: 'Please correct the highlighted fields.',
      fieldErrors,
    };
  }

  const uploadError = await verifyUploads(values);
  if (uploadError) return uploadError;
  const coverPath = values.coverFile || null;
  const pdfPath = values.pdfFile || null;
  const epubPath = values.epubFile || null;

  const { error } = await supabase.from('books').insert({
    slug: values.slug,
    title: values.title,
    author: values.author,
    short_description: values.shortDescription,
    long_description: values.longDescription,
    price_cents: values.priceCents,
    currency_code: 'ZAR',
    cover_path: coverPath,
    pdf_path: pdfPath,
    epub_path: epubPath,
    is_active: values.isActive,
    sort_order: values.sortOrder,
  });

  if (error) {
    const message = error.code === '23505' ? 'That slug is already in use.' : error.message;
    return { status: 'error', message };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/books');
  revalidatePath('/');
  return { status: 'success', message: 'created' };
}

export async function updateBook(
  bookId: string,
  _previousState: BookActionState,
  formData: FormData,
): Promise<BookActionState> {
  const supabase = await requireAdministrator();
  const { data: existingBook, error: existingError } = await supabase
    .from('books')
    .select('id, cover_path, pdf_path, epub_path')
    .eq('id', bookId)
    .maybeSingle();

  if (existingError || !existingBook) {
    return { status: 'error', message: 'The book could not be found.' };
  }

  const { values, fieldErrors } = validateBookInput(formData, existingBook);

  if (Object.keys(fieldErrors).length > 0 || values.priceCents === null || values.sortOrder === null) {
    return {
      status: 'error',
      message: 'Please correct the highlighted fields.',
      fieldErrors,
    };
  }

  const uploadError = await verifyUploads(values);
  if (uploadError) return uploadError;
  const coverPath = values.coverFile || existingBook.cover_path;
  const pdfPath = values.pdfFile || existingBook.pdf_path;
  const epubPath = values.epubFile || existingBook.epub_path;

  const { error } = await supabase
    .from('books')
    .update({
      slug: values.slug,
      title: values.title,
      author: values.author,
      short_description: values.shortDescription,
      long_description: values.longDescription,
      price_cents: values.priceCents,
      cover_path: coverPath,
      pdf_path: pdfPath,
      epub_path: epubPath,
      is_active: values.isActive,
      sort_order: values.sortOrder,
    })
    .eq('id', bookId);

  if (error) {
    const message = error.code === '23505' ? 'That slug is already in use.' : error.message;
    return { status: 'error', message };
  }

  // Previous files are deliberately retained so a replacement can be rolled back.
  // Any future cleanup must use a reviewed, non-destructive archive workflow.
  revalidatePath('/admin');
  revalidatePath('/admin/books');
  revalidatePath(`/admin/books/${bookId}/edit`);
  revalidatePath('/');
  return { status: 'success', message: 'updated' };
}

export async function setBookPublished(formData: FormData) {
  const supabase = await requireAdministrator();
  const bookId = textValue(formData, 'book_id');
  const shouldPublish = textValue(formData, 'publish') === 'true';

  const { data: book } = await supabase
    .from('books')
    .select('cover_path, pdf_path, epub_path')
    .eq('id', bookId)
    .maybeSingle();

  if (!book) {
    redirect('/admin/books?status=not-found');
  }

  if (shouldPublish && (!book.cover_path || (!book.pdf_path && !book.epub_path))) {
    redirect('/admin/books?status=incomplete');
  }

  await supabase.from('books').update({ is_active: shouldPublish }).eq('id', bookId);
  revalidatePath('/admin');
  revalidatePath('/admin/books');
  revalidatePath('/');
  redirect(`/admin/books?status=${shouldPublish ? 'published' : 'unpublished'}`);
}
