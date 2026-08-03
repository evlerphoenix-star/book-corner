import Storefront from '../../components/storefront/Storefront';
import type { StorefrontBook } from '../../components/storefront/types';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface BookRow {
  id: string;
  slug: string;
  title: string;
  author: string;
  short_description: string;
  long_description: string;
  price_cents: number;
  currency_code: string;
  cover_path: string | null;
}

export default async function HomePage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('books')
    .select('id, slug, title, author, short_description, long_description, price_cents, currency_code, cover_path')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  const books: StorefrontBook[] = ((data ?? []) as BookRow[])
    .filter((book) => Boolean(book.cover_path))
    .map((book) => {
      const { data: publicCover } = supabase.storage
        .from('book-covers')
        .getPublicUrl(book.cover_path as string);

      return {
        id: book.id,
        slug: book.slug,
        title: book.title,
        author: book.author,
        shortDescription: book.short_description,
        longDescription: book.long_description,
        priceCents: book.price_cents,
        currencyCode: 'ZAR' as const,
        coverUrl: publicCover.publicUrl,
      };
    });

  return (
    <Storefront
      books={books}
      contact={{
        email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
        whatsapp: process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || null,
      }}
      paymentConfig={{
        bankName: process.env.NEXT_PUBLIC_EFT_BANK_NAME || null,
        accountName: process.env.NEXT_PUBLIC_EFT_ACCOUNT_NAME || null,
        accountNumber: process.env.NEXT_PUBLIC_EFT_ACCOUNT_NUMBER || null,
        branchCode: process.env.NEXT_PUBLIC_EFT_BRANCH_CODE || null,
        accountType: process.env.NEXT_PUBLIC_EFT_ACCOUNT_TYPE || null,
      }}
      loadError={error ? 'Unable to load the public catalogue.' : null}
    />
  );
}
