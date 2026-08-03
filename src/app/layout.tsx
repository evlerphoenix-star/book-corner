import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { getStoreOrigin } from '@/lib/store-origin';

const storeOrigin = getStoreOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(storeOrigin),
  title: {
    default: 'Book Corner | Practical South African Digital Books',
    template: '%s | Book Corner',
  },
  description:
    'Browse practical South African digital books designed to turn complicated subjects into clear, useful next steps.',
  applicationName: 'Book Corner',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Book Corner',
    description: 'Practical South African digital books, kept within reach.',
    type: 'website',
    locale: 'en_ZA',
    siteName: 'Book Corner',
    url: storeOrigin,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0c0a09',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-ZA">
      <body className="bg-stone-100 antialiased">{children}</body>
    </html>
  );
}
