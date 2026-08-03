'use server';

import { randomUUID } from 'crypto';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

export type BookActionState = {
  status: 'idle' | 'error';
  message: string;
  fieldErrors?: Record<string, string>;
};

type ExistingBookFiles = {
  cover_path: string | null;
  pdf_path: string | null;
  epub_path: string | null;
};

type UploadedObject = {
  bucket: 'book-covers' | 'book-files';
  path: string;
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

function fileFromForm(formData: FormData, name: string): File | null {
  const value = formData.get(name);
  return value instanceof File && value.size > 0 ? value : null;
}

function extensionForFile(file: File, kind: 'cover' | 'pdf' | 'epub'): string | null {
  const lowerName = file.name.toLowerCase();

  if (kind === 'cover') {
    if (file.type === 'image/jpeg' || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      return 'jpg';
    }
    if (file.type === 'image/png' || lowerName.endsWith('.png')) {
      return 'png';
    }
    if (file.type === 'image/webp' || lowerName.endsWith('.webp')) {
      return 'webp';
    }
    if (file.type === 'image/avif' || lowerName.endsWith('.avif')) {
      return 'avif';
    }
    return null;
  }

  if (kind === 'pdf') {
    return file.type === 'application/pdf' || lowerName.endsWith('.pdf') ? 'pdf' : null;
  }

  return file.type === 'application/epub+zip' || lowerName.endsWith('.epub') ? 'epub' : null;
}

function validateFileSizes(
  coverFile: File | null,
  pdfFile: File | null,
  epubFile: File | null,
  fieldErrors: Record<string, string>,
) {
  if (coverFile && coverFile.size > 10 * 1024 * 1024) {
    fieldErrors.cover_file = 'Cover images must be 10 MB or smaller.';
  }

  if (pdfFile && pdfFile.size > 100 * 1024 * 1024) {
    fieldErrors.pdf_file = 'PDF files must be 100 MB or smaller.';
  }

  if (epubFile && epubFile.size > 100 * 1024 * 1024) {
    fieldErrors.epub_file = 'EPUB files must be 100 MB or smaller.';
  }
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

async function uploadFile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bucket: UploadedObject['bucket'],
  slug: string,
  file: File,
  kind: 'cover' | 'pdf' | 'epub',
): Promise<{ path: string } | { error: string }> {
  const extension = extensionForFile(file, kind);

  if (!extension) {
    const expected = kind === 'cover' ? 'JPG, PNG, WebP or AVIF' : kind.toUpperCase();
    return { error: `The ${kind} file must be a valid ${expected} file.` };
  }

  const path = `${slug}/${Date.now()}-${randomUUID()}.${extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const coverContentTypes: Record<string, string> = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
  };
  const contentType =
    kind === 'epub'
      ? 'application/epub+zip'
      : kind === 'pdf'
        ? 'application/pdf'
        : coverContentTypes[extension];

  const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
    contentType,
    upsert: false,
    cacheControl: kind === 'cover' ? '3600' : undefined,
  });

  return error ? { error: error.message } : { path };
}

async function rollbackUploads(
  supabase: Awaited<ReturnType<typeof createClient>>,
  uploadedObjects: UploadedObject[],
) {
  const coverPaths = uploadedObjects
    .filter((item) => item.bucket === 'book-covers')
    .map((item) => item.path);
  const bookPaths = uploadedObjects
    .filter((item) => item.bucket === 'book-files')
    .map((item) => item.path);

  if (coverPaths.length > 0) {
    await supabase.storage.from('book-covers').remove(coverPaths);
  }

  if (bookPaths.length > 0) {
    await supabase.storage.from('book-files').remove(bookPaths);
  }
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

  const coverFile = fileFromForm(formData, 'cover_file');
  const pdfFile = fileFromForm(formData, 'pdf_file');
  const epubFile = fileFromForm(formData, 'epub_file');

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

  validateFileSizes(coverFile, pdfFile, epubFile, fieldErrors);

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

  const uploadedObjects: UploadedObject[] = [];
  let coverPath: string | null = null;
  let pdfPath: string | null = null;
  let epubPath: string | null = null;

  if (values.coverFile) {
    const result = await uploadFile(supabase, 'book-covers', values.slug, values.coverFile, 'cover');
    if ('error' in result) {
      return { status: 'error', message: `Cover upload failed: ${result.error}` };
    }
    coverPath = result.path;
    uploadedObjects.push({ bucket: 'book-covers', path: result.path });
  }

  if (values.pdfFile) {
    const result = await uploadFile(supabase, 'book-files', values.slug, values.pdfFile, 'pdf');
    if ('error' in result) {
      await rollbackUploads(supabase, uploadedObjects);
      return { status: 'error', message: `PDF upload failed: ${result.error}` };
    }
    pdfPath = result.path;
    uploadedObjects.push({ bucket: 'book-files', path: result.path });
  }

  if (values.epubFile) {
    const result = await uploadFile(supabase, 'book-files', values.slug, values.epubFile, 'epub');
    if ('error' in result) {
      await rollbackUploads(supabase, uploadedObjects);
      return { status: 'error', message: `EPUB upload failed: ${result.error}` };
    }
    epubPath = result.path;
    uploadedObjects.push({ bucket: 'book-files', path: result.path });
  }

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
    await rollbackUploads(supabase, uploadedObjects);
    const message = error.code === '23505' ? 'That slug is already in use.' : error.message;
    return { status: 'error', message };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/books');
  revalidatePath('/');
  redirect('/admin/books?status=created');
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

  const uploadedObjects: UploadedObject[] = [];
  let coverPath = existingBook.cover_path;
  let pdfPath = existingBook.pdf_path;
  let epubPath = existingBook.epub_path;

  if (values.coverFile) {
    const result = await uploadFile(supabase, 'book-covers', values.slug, values.coverFile, 'cover');
    if ('error' in result) {
      return { status: 'error', message: `Cover upload failed: ${result.error}` };
    }
    coverPath = result.path;
    uploadedObjects.push({ bucket: 'book-covers', path: result.path });
  }

  if (values.pdfFile) {
    const result = await uploadFile(supabase, 'book-files', values.slug, values.pdfFile, 'pdf');
    if ('error' in result) {
      await rollbackUploads(supabase, uploadedObjects);
      return { status: 'error', message: `PDF upload failed: ${result.error}` };
    }
    pdfPath = result.path;
    uploadedObjects.push({ bucket: 'book-files', path: result.path });
  }

  if (values.epubFile) {
    const result = await uploadFile(supabase, 'book-files', values.slug, values.epubFile, 'epub');
    if ('error' in result) {
      await rollbackUploads(supabase, uploadedObjects);
      return { status: 'error', message: `EPUB upload failed: ${result.error}` };
    }
    epubPath = result.path;
    uploadedObjects.push({ bucket: 'book-files', path: result.path });
  }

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
    await rollbackUploads(supabase, uploadedObjects);
    const message = error.code === '23505' ? 'That slug is already in use.' : error.message;
    return { status: 'error', message };
  }

  // Previous files are deliberately retained so a replacement can be rolled back.
  // Any future cleanup must use a reviewed, non-destructive archive workflow.
  revalidatePath('/admin');
  revalidatePath('/admin/books');
  revalidatePath(`/admin/books/${bookId}/edit`);
  revalidatePath('/');
  redirect('/admin/books?status=updated');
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
