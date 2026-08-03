export interface StorefrontBook {
  id: string;
  slug: string;
  title: string;
  author: string;
  shortDescription: string;
  longDescription: string;
  priceCents: number;
  currencyCode: 'ZAR';
  coverUrl: string;
}

export interface StorefrontContact {
  email: string | null;
  whatsapp: string | null;
}

export interface StorefrontPaymentConfig {
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  branchCode: string | null;
  accountType: string | null;
}
