'use client';

import useEmblaCarousel from 'embla-carousel-react';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import {
  BasketIcon,
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  MinusIcon,
} from './icons';
import type {
  StorefrontBook,
  StorefrontContact,
  StorefrontPaymentConfig,
} from './types';

interface StorefrontProps {
  books: StorefrontBook[];
  contact: StorefrontContact;
  paymentConfig: StorefrontPaymentConfig;
  loadError?: string | null;
}

type InfoPanel = 'about' | 'contact' | null;
type DeliveryMethod = 'email' | 'whatsapp';
type PaymentMethod = 'eft' | 'cash';

type OrderConfirmation = {
  orderReference: string;
  paymentReference: string;
  paymentMethod: 'EFT' | 'CASH';
  totalCents: number;
  paymentStatus: string;
  fulfilmentStatus: string;
  createdAt: string;
};

const CART_STORAGE_KEY = 'book-corner-basket-v1';

function formatRand(cents: number): string {
  const amount = new Intl.NumberFormat('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);

  return `R ${amount}`;
}

function safeStoredIds(value: string | null, validIds: Set<string>): string[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is string => typeof item === 'string' && validIds.has(item),
    );
  } catch {
    return [];
  }
}

function BrandMark() {
  return (
    <span className="flex items-center gap-3">
      <span className="grid h-10 w-10 place-items-center rounded-xl border border-amber-400/35 bg-amber-300/10 text-amber-300 shadow-inner shadow-amber-300/5">
        <BookOpenIcon className="h-6 w-6" />
      </span>
      <span>
        <span className="block text-[0.68rem] font-semibold uppercase tracking-[0.3em] text-amber-300">
          Newbooks.co.za
        </span>
        <span className="block font-serif text-xl font-semibold tracking-tight text-stone-50">
          Book Corner
        </span>
      </span>
    </span>
  );
}

function Overlay({ children, labelledBy, onClose }: {
  children: ReactNode;
  labelledBy: string;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      aria-labelledby={labelledBy}
      aria-modal="true"
      className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-stone-950/85 p-4 backdrop-blur-sm sm:p-8"
      onMouseDown={(event: MouseEvent<HTMLDivElement>) => {
        if (event.currentTarget === event.target) onClose();
      }}
      role="dialog"
    >
      <div className="relative my-auto w-full max-w-3xl overflow-hidden rounded-[1.75rem] border border-amber-900/45 bg-stone-50 shadow-2xl shadow-black/40">
        <button
          aria-label="Close dialog"
          className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-stone-300 bg-white/90 text-stone-700 shadow-sm transition hover:border-amber-600 hover:text-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-600"
          onClick={onClose}
          ref={closeButtonRef}
          type="button"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
        {children}
      </div>
    </div>
  );
}

function InfoModal({ panel, contact, onClose }: {
  panel: Exclude<InfoPanel, null>;
  contact: StorefrontContact;
  onClose: () => void;
}) {
  const isAbout = panel === 'about';
  const headingId = `${panel}-dialog-title`;

  return (
    <Overlay labelledBy={headingId} onClose={onClose}>
      <div className="wood-panel px-6 py-12 text-stone-100 sm:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-300">
          {isAbout ? 'Our shelf' : 'Speak to us'}
        </p>
        <h2 className="mt-2 max-w-xl font-serif text-4xl font-semibold" id={headingId}>
          {isAbout ? 'Useful books for real-world decisions.' : 'Contact Book Corner'}
        </h2>
      </div>
      <div className="space-y-5 px-6 py-8 text-[1.02rem] leading-7 text-stone-700 sm:px-10 sm:py-10">
        {isAbout ? (
          <>
            <p>
              Book Corner is an independent South African digital bookstore focused on practical,
              readable guides that turn complicated subjects into clear next steps.
            </p>
            <p>
              Every title is delivered digitally after payment has been verified. Customer accounts
              are not required, and paid book files remain in private storage.
            </p>
          </>
        ) : (
          <>
            <p>
              Questions about a title or an existing order are welcome. Use the details below and
              include your Book Corner order reference whenever possible.
            </p>
            {(contact.email || contact.whatsapp) ? (
              <div className="grid gap-3 rounded-2xl border border-stone-200 bg-stone-100 p-5">
                {contact.email && (
                  <a className="font-semibold text-amber-900 underline-offset-4 hover:underline" href={`mailto:${contact.email}`}>
                    {contact.email}
                  </a>
                )}
                {contact.whatsapp && (
                  <a
                    className="font-semibold text-amber-900 underline-offset-4 hover:underline"
                    href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    WhatsApp {contact.whatsapp}
                  </a>
                )}
              </div>
            ) : (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
                Public support details are being finalised. They will appear here before launch.
              </p>
            )}
          </>
        )}
      </div>
    </Overlay>
  );
}

function BookModal({ book, inBasket, onAdd, onClose }: {
  book: StorefrontBook;
  inBasket: boolean;
  onAdd: () => void;
  onClose: () => void;
}) {
  const headingId = `book-dialog-${book.id}`;
  const paragraphs = book.longDescription
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <Overlay labelledBy={headingId} onClose={onClose}>
      <div className="grid md:grid-cols-[minmax(15rem,0.75fr)_1.25fr]">
        <div className="wood-panel grid min-h-[22rem] place-items-center p-8 sm:p-10">
          <div className="book-cover-frame w-full max-w-[15rem]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={`Cover of ${book.title}`} className="h-auto w-full" src={book.coverUrl} />
          </div>
        </div>
        <div className="flex flex-col px-6 py-10 sm:px-10 sm:py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-amber-700">
            Digital edition
          </p>
          <h2 className="mt-3 pr-10 font-serif text-3xl font-semibold leading-tight text-stone-950 sm:text-4xl" id={headingId}>
            {book.title}
          </h2>
          <p className="mt-2 text-stone-500">by {book.author}</p>
          <div className="mt-7 space-y-4 text-[0.98rem] leading-7 text-stone-700">
            {(paragraphs.length ? paragraphs : [book.shortDescription]).map((paragraph, index) => (
              <p key={`${book.id}-${index}`}>{paragraph}</p>
            ))}
          </div>
          <div className="mt-auto pt-8">
            <div className="mb-4 flex items-end justify-between gap-4 border-t border-stone-200 pt-6">
              <span className="text-sm text-stone-500">Once-off price</span>
              <span className="font-serif text-3xl font-semibold text-stone-950">{formatRand(book.priceCents)}</span>
            </div>
            <button
              className="w-full rounded-xl bg-amber-700 px-5 py-3.5 font-semibold text-white shadow-lg shadow-amber-900/15 transition hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:ring-offset-2 disabled:cursor-default disabled:bg-emerald-700"
              disabled={inBasket}
              onClick={onAdd}
              type="button"
            >
              {inBasket ? 'In your basket' : 'Add to basket'}
            </button>
          </div>
        </div>
      </div>
    </Overlay>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm font-semibold text-stone-800">
      <span>{label}</span>
      <span className="mt-2 block">{children}</span>
      {hint && <span className="mt-1 block text-xs font-normal text-stone-500">{hint}</span>}
    </label>
  );
}

function OrderConfirmationPanel({ order, paymentConfig, contact }: {
  order: OrderConfirmation;
  paymentConfig: StorefrontPaymentConfig;
  contact: StorefrontContact;
}) {
  const hasCompleteBankDetails = Boolean(
    paymentConfig.bankName &&
    paymentConfig.accountName &&
    paymentConfig.accountNumber,
  );

  return (
    <div className="space-y-6 px-6 py-8 sm:px-10">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Order received</p>
        <h3 className="mt-2 font-serif text-3xl font-semibold">Thank you. Your order is safely recorded.</h3>
        <p className="mt-3 text-sm leading-6 text-emerald-900/80">
          Your digital book will be delivered only after payment has been manually verified.
        </p>
      </div>

      <dl className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Order reference</dt>
          <dd className="mt-1 font-mono font-semibold text-stone-950">{order.orderReference}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Payment reference</dt>
          <dd className="mt-1 font-mono font-semibold text-stone-950">{order.paymentReference}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Payment method</dt>
          <dd className="mt-1 font-semibold text-stone-950">{order.paymentMethod === 'EFT' ? 'Electronic funds transfer (EFT)' : 'Cash'}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-[0.16em] text-stone-500">Amount due</dt>
          <dd className="mt-1 font-serif text-2xl font-semibold text-stone-950">{formatRand(order.totalCents)}</dd>
        </div>
      </dl>

      {order.paymentMethod === 'EFT' ? (
        hasCompleteBankDetails ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
            <h3 className="font-semibold">EFT payment details</h3>
            <dl className="mt-4 grid gap-2 sm:grid-cols-[10rem_1fr]">
              <dt className="text-amber-800">Bank</dt><dd className="font-semibold">{paymentConfig.bankName}</dd>
              <dt className="text-amber-800">Account name</dt><dd className="font-semibold">{paymentConfig.accountName}</dd>
              <dt className="text-amber-800">Account number</dt><dd className="font-mono font-semibold">{paymentConfig.accountNumber}</dd>
              {paymentConfig.accountType && <><dt className="text-amber-800">Account type</dt><dd className="font-semibold">{paymentConfig.accountType}</dd></>}
              {paymentConfig.branchCode && <><dt className="text-amber-800">Branch code</dt><dd className="font-mono font-semibold">{paymentConfig.branchCode}</dd></>}
              <dt className="text-amber-800">Use this reference</dt><dd className="font-mono font-semibold">{order.paymentReference}</dd>
            </dl>
          </section>
        ) : (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
            Book Corner will send the EFT details using your selected delivery contact. Keep both
            references above available.
          </section>
        )
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
          Contact Book Corner to arrange the cash payment. Quote your order reference and payment
          reference so the payment can be matched correctly.
        </section>
      )}

      {(contact.email || contact.whatsapp) && (
        <p className="text-sm leading-6 text-stone-600">
          Need help?{' '}
          {contact.email && <a className="font-semibold text-amber-800 hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a>}
          {contact.email && contact.whatsapp && ' or '}
          {contact.whatsapp && <a className="font-semibold text-amber-800 hover:underline" href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp {contact.whatsapp}</a>}.
        </p>
      )}
    </div>
  );
}

function BasketDrawer({ books, contact, paymentConfig, onClose, onOrderCreated, onRemove }: {
  books: StorefrontBook[];
  contact: StorefrontContact;
  paymentConfig: StorefrontPaymentConfig;
  onClose: () => void;
  onOrderCreated: () => void;
  onRemove: (bookId: string) => void;
}) {
  const headingId = 'basket-dialog-title';
  const total = books.reduce((sum, book) => sum + book.priceCents, 0);
  const requestIdRef = useRef<string | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('email');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('eft');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (books.length === 0) {
      setError('Your basket is empty.');
      return;
    }

    const formData = new FormData(event.currentTarget);
    const customerName = String(formData.get('customer_name') ?? '').trim();
    const email = String(formData.get('customer_email') ?? '').trim();
    const phone = String(formData.get('customer_phone') ?? '').trim();
    const customerNote = String(formData.get('customer_note') ?? '').trim();

    if (!customerName) {
      setError('Please enter your full name.');
      return;
    }
    if (deliveryMethod === 'email' && !email) {
      setError('Please enter the email address where the book must be delivered.');
      return;
    }
    if (deliveryMethod === 'whatsapp' && !phone) {
      setError('Please enter the WhatsApp number where the book must be delivered.');
      return;
    }

    requestIdRef.current ??= window.crypto.randomUUID();
    setSubmitting(true);

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: requestIdRef.current,
          paymentMethod,
          customer: {
            name: customerName,
            email,
            phone,
            deliveryMethod,
          },
          customerNote,
          items: books.map((book) => ({ bookId: book.id, quantity: 1 })),
        }),
      });

      const result: unknown = await response.json();
      if (!response.ok || typeof result !== 'object' || result === null) {
        throw new Error('Unable to place the order at this time.');
      }

      const parsed = result as Partial<OrderConfirmation> & { error?: string };
      if (
        typeof parsed.orderReference !== 'string' ||
        typeof parsed.paymentReference !== 'string' ||
        (parsed.paymentMethod !== 'EFT' && parsed.paymentMethod !== 'CASH') ||
        typeof parsed.totalCents !== 'number' ||
        typeof parsed.paymentStatus !== 'string' ||
        typeof parsed.fulfilmentStatus !== 'string' ||
        typeof parsed.createdAt !== 'string'
      ) {
        throw new Error(parsed.error || 'Unable to place the order at this time.');
      }

      setConfirmation(parsed as OrderConfirmation);
      onOrderCreated();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to place the order at this time.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Overlay labelledBy={headingId} onClose={onClose}>
      <div className="wood-panel px-6 py-10 text-stone-100 sm:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-300">
          {confirmation ? 'Order confirmation' : 'Your selection'}
        </p>
        <h2 className="mt-2 font-serif text-4xl font-semibold" id={headingId}>
          {confirmation ? 'Order received' : 'Book basket'}
        </h2>
      </div>

      {confirmation ? (
        <OrderConfirmationPanel contact={contact} order={confirmation} paymentConfig={paymentConfig} />
      ) : books.length === 0 ? (
        <div className="px-6 py-16 text-center sm:px-10">
          <BookOpenIcon className="mx-auto h-10 w-10 text-stone-300" />
          <p className="mt-4 font-serif text-2xl text-stone-800">Your basket is empty.</p>
          <p className="mt-2 text-stone-500">Choose a title from the shelf to begin.</p>
        </div>
      ) : (
        <form className="px-6 py-8 sm:px-10" onSubmit={submitOrder}>
          <div className="divide-y divide-stone-200">
            {books.map((book) => (
              <div className="flex items-center gap-4 py-4 first:pt-0" key={book.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="" className="h-16 w-11 rounded object-cover shadow" src={book.coverUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-stone-900">{book.title}</p>
                  <p className="text-sm text-stone-500">{book.author}</p>
                  <p className="mt-1 text-sm font-semibold text-amber-800">{formatRand(book.priceCents)}</p>
                </div>
                <button
                  aria-label={`Remove ${book.title} from basket`}
                  className="grid h-9 w-9 place-items-center rounded-full border border-stone-300 text-stone-500 transition hover:border-red-300 hover:text-red-700"
                  onClick={() => onRemove(book.id)}
                  type="button"
                >
                  <MinusIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between border-t-2 border-stone-900 pt-5">
            <span className="font-semibold text-stone-600">Total</span>
            <span className="font-serif text-3xl font-semibold text-stone-950">{formatRand(total)}</span>
          </div>

          <div className="mt-8 grid gap-5 rounded-2xl border border-stone-200 bg-stone-100 p-5">
            <h3 className="font-serif text-2xl font-semibold text-stone-950">Delivery and payment details</h3>
            <Field label="Full name">
              <input className="checkout-input" maxLength={120} name="customer_name" required type="text" />
            </Field>

            <fieldset>
              <legend className="text-sm font-semibold text-stone-800">Deliver my book by</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <label className="checkout-choice">
                  <input checked={deliveryMethod === 'email'} name="delivery_method" onChange={() => setDeliveryMethod('email')} type="radio" value="email" />
                  Email
                </label>
                <label className="checkout-choice">
                  <input checked={deliveryMethod === 'whatsapp'} name="delivery_method" onChange={() => setDeliveryMethod('whatsapp')} type="radio" value="whatsapp" />
                  WhatsApp
                </label>
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email address" hint={deliveryMethod === 'email' ? 'Required for email delivery.' : 'Optional receipt/contact address.'}>
                <input className="checkout-input" maxLength={254} name="customer_email" required={deliveryMethod === 'email'} type="email" />
              </Field>
              <Field label="Mobile / WhatsApp number" hint={deliveryMethod === 'whatsapp' ? 'Required for WhatsApp delivery.' : 'Optional contact number.'}>
                <input className="checkout-input" maxLength={20} name="customer_phone" required={deliveryMethod === 'whatsapp'} type="tel" />
              </Field>
            </div>

            <fieldset>
              <legend className="text-sm font-semibold text-stone-800">Payment method</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <label className="checkout-choice">
                  <input checked={paymentMethod === 'eft'} name="payment_method" onChange={() => setPaymentMethod('eft')} type="radio" value="eft" />
                  EFT
                </label>
                <label className="checkout-choice">
                  <input checked={paymentMethod === 'cash'} name="payment_method" onChange={() => setPaymentMethod('cash')} type="radio" value="cash" />
                  Cash
                </label>
              </div>
            </fieldset>

            <Field label="Order note (optional)" hint="Do not include passwords, card details or other sensitive information.">
              <textarea className="checkout-input min-h-24 resize-y" maxLength={1000} name="customer_note" />
            </Field>
          </div>

          {error && (
            <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" role="alert">
              {error}
            </p>
          )}

          <button
            className="mt-6 w-full rounded-xl bg-amber-700 px-5 py-3.5 font-semibold text-white shadow-lg shadow-amber-900/15 transition hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:ring-offset-2 disabled:cursor-wait disabled:bg-stone-400"
            disabled={submitting}
            type="submit"
          >
            {submitting ? 'Recording your order…' : `Place order — ${formatRand(total)}`}
          </button>
          <p className="mt-3 text-center text-xs leading-5 text-stone-500">
            No card payment is taken here. The order total is recalculated securely on the server,
            and digital files remain private until payment is approved.
          </p>
        </form>
      )}
    </Overlay>
  );
}

export default function Storefront({ books, contact, paymentConfig, loadError }: StorefrontProps) {
  const validBookIds = useMemo(() => new Set(books.map((book) => book.id)), [books]);
  const booksById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const [emblaRef, emblaApi] = useEmblaCarousel({ align: 'start', containScroll: 'trimSnaps', dragFree: true });
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [selectedBook, setSelectedBook] = useState<StorefrontBook | null>(null);
  const [infoPanel, setInfoPanel] = useState<InfoPanel>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [basketIds, setBasketIds] = useState<string[]>([]);
  const [basketHydrated, setBasketHydrated] = useState(false);
  const selectedScrollSnap = useRef(0);

  const basketBooks = basketIds
    .map((id) => booksById.get(id))
    .filter((book): book is StorefrontBook => Boolean(book));

  useEffect(() => {
    setBasketIds(safeStoredIds(window.localStorage.getItem(CART_STORAGE_KEY), validBookIds));
    setBasketHydrated(true);
  }, [validBookIds]);

  useEffect(() => {
    if (!basketHydrated) return;
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(basketIds));
  }, [basketHydrated, basketIds]);

  const updateScrollButtons = useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    updateScrollButtons();
    emblaApi.on('select', updateScrollButtons);
    emblaApi.on('reInit', updateScrollButtons);
    return () => {
      emblaApi.off('select', updateScrollButtons);
      emblaApi.off('reInit', updateScrollButtons);
    };
  }, [emblaApi, updateScrollButtons]);

  function openBook(book: StorefrontBook) {
    selectedScrollSnap.current = emblaApi?.selectedScrollSnap() ?? 0;
    setSelectedBook(book);
  }

  function closeBook() {
    setSelectedBook(null);
    window.requestAnimationFrame(() => emblaApi?.scrollTo(selectedScrollSnap.current, true));
  }

  function addToBasket(bookId: string) {
    setBasketIds((current) => (current.includes(bookId) ? current : [...current, bookId]));
  }

  return (
    <div className="min-h-screen bg-[#efe7d7] text-stone-950">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-stone-950/95 text-stone-100 shadow-lg shadow-black/20 backdrop-blur">
        <div className="mx-auto flex max-w-[92rem] items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <button className="text-left" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} type="button">
            <BrandMark />
          </button>
          <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-2">
            <button className="header-link hidden sm:inline-flex" onClick={() => setInfoPanel('about')} type="button">About</button>
            <button className="header-link hidden sm:inline-flex" onClick={() => setInfoPanel('contact')} type="button">Contact</button>
            <Link className="header-link hidden md:inline-flex" href="/admin">Admin</Link>
            <button
              aria-label={`Open basket with ${basketIds.length} book${basketIds.length === 1 ? '' : 's'}`}
              className="relative ml-1 inline-flex h-11 items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 text-sm font-semibold text-amber-100 transition hover:bg-amber-300/20 focus:outline-none focus:ring-2 focus:ring-amber-300"
              onClick={() => setBasketOpen(true)}
              type="button"
            >
              <BasketIcon className="h-5 w-5" />
              <span className="hidden sm:inline">Basket</span>
              <span className="grid min-w-5 place-items-center rounded-full bg-amber-400 px-1.5 py-0.5 text-xs font-bold text-stone-950">{basketIds.length}</span>
            </button>
          </nav>
        </div>
        <div className="flex justify-center gap-6 border-t border-white/10 py-2 text-sm sm:hidden">
          <button className="text-stone-300 hover:text-amber-300" onClick={() => setInfoPanel('about')} type="button">About</button>
          <button className="text-stone-300 hover:text-amber-300" onClick={() => setInfoPanel('contact')} type="button">Contact</button>
          <Link className="text-stone-300 hover:text-amber-300" href="/admin">Admin</Link>
        </div>
      </header>

      <main>
        <section className="wood-hero overflow-hidden px-4 pb-16 pt-14 text-center text-stone-100 sm:px-6 sm:pb-20 sm:pt-20">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.34em] text-amber-300">Practical digital books</p>
            <h1 className="mt-5 font-serif text-4xl font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">
              Clear guidance.<br />Kept within reach.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-stone-300 sm:text-lg">
              Browse independent South African guides designed to make difficult subjects easier to understand and act on.
            </p>
          </div>
        </section>

        <section className="relative -mt-8 px-3 pb-16 sm:px-6 lg:px-10" id="book-shelf">
          <div className="bookshelf mx-auto max-w-[92rem] rounded-[1.75rem] px-4 pb-9 pt-7 sm:px-7 sm:pb-12 sm:pt-9 lg:px-10">
            <div className="mb-6 flex items-end justify-between gap-4 px-1 text-stone-100">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-300">The current collection</p>
                <h2 className="mt-2 font-serif text-3xl font-semibold sm:text-4xl">Choose your next useful read</h2>
              </div>
              {books.length > 1 && (
                <div className="hidden gap-2 sm:flex">
                  <button aria-label="Previous books" className="shelf-arrow" disabled={!canScrollPrev} onClick={() => emblaApi?.scrollPrev()} type="button"><ChevronLeftIcon className="h-5 w-5" /></button>
                  <button aria-label="Next books" className="shelf-arrow" disabled={!canScrollNext} onClick={() => emblaApi?.scrollNext()} type="button"><ChevronRightIcon className="h-5 w-5" /></button>
                </div>
              )}
            </div>

            {loadError ? (
              <div className="rounded-2xl border border-red-300/40 bg-red-950/35 px-6 py-10 text-center text-red-100">
                <p className="font-semibold">The shelf could not be loaded.</p>
                <p className="mt-2 text-sm text-red-200/80">Please refresh the page in a moment.</p>
              </div>
            ) : books.length === 0 ? (
              <div className="shelf-empty rounded-2xl px-6 py-16 text-center text-stone-200">
                <BookOpenIcon className="mx-auto h-12 w-12 text-amber-300/70" />
                <h3 className="mt-5 font-serif text-3xl font-semibold">The first titles are being prepared.</h3>
                <p className="mx-auto mt-3 max-w-xl leading-7 text-stone-400">Our opening collection is currently in final review. Please check back soon.</p>
              </div>
            ) : (
              <div className="overflow-hidden" ref={emblaRef}>
                <div className="-ml-4 flex touch-pan-y sm:-ml-5">
                  {books.map((book) => {
                    const inBasket = basketIds.includes(book.id);
                    return (
                      <article className="min-w-0 flex-[0_0_82%] pl-4 sm:flex-[0_0_45%] sm:pl-5 md:flex-[0_0_31%] lg:flex-[0_0_23%] xl:flex-[0_0_19%]" key={book.id}>
                        <div className="book-card group flex h-full flex-col rounded-2xl bg-stone-50 p-3 shadow-xl shadow-black/25">
                          <button className="book-cover-frame relative block aspect-[2/3] w-full overflow-hidden text-left focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-4 focus:ring-offset-[#4a2617]" onClick={() => openBook(book)} type="button">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img alt={`Cover of ${book.title}`} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]" loading="lazy" src={book.coverUrl} />
                            <span className="absolute inset-x-3 bottom-3 rounded-lg bg-stone-950/88 px-3 py-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-white opacity-0 backdrop-blur transition group-hover:opacity-100 group-focus-within:opacity-100">View details</span>
                          </button>
                          <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
                            <button className="text-left" onClick={() => openBook(book)} type="button">
                              <h3 className="font-serif text-xl font-semibold leading-tight text-stone-950 transition group-hover:text-amber-800">{book.title}</h3>
                            </button>
                            <p className="mt-1 text-sm text-stone-500">{book.author}</p>
                            <p className="mt-3 line-clamp-3 text-sm leading-6 text-stone-600">{book.shortDescription}</p>
                            <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                              <span className="font-serif text-xl font-semibold text-stone-950">{formatRand(book.priceCents)}</span>
                              <button className="rounded-lg bg-amber-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-600 disabled:bg-emerald-700" disabled={inBasket} onClick={() => addToBasket(book.id)} type="button">{inBasket ? 'Added' : 'Add'}</button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {books.length > 1 && (
              <div className="mt-6 flex justify-center gap-2 sm:hidden">
                <button aria-label="Previous books" className="shelf-arrow" disabled={!canScrollPrev} onClick={() => emblaApi?.scrollPrev()} type="button"><ChevronLeftIcon className="h-5 w-5" /></button>
                <button aria-label="Next books" className="shelf-arrow" disabled={!canScrollNext} onClick={() => emblaApi?.scrollNext()} type="button"><ChevronRightIcon className="h-5 w-5" /></button>
              </div>
            )}
          </div>
        </section>

        <section className="border-y border-stone-300/70 bg-stone-100 px-5 py-12 sm:py-16">
          <div className="mx-auto grid max-w-5xl gap-8 text-center sm:grid-cols-3">
            {[
              ['No customer account', 'Choose your book and provide delivery details only when placing the order.'],
              ['Manual payment checks', 'EFT or cash payments are verified before the digital book is delivered.'],
              ['Private paid files', 'Book files are kept in restricted storage and are never exposed on the public shelf.'],
            ].map(([heading, copy]) => (
              <div key={heading}>
                <h2 className="font-serif text-xl font-semibold text-stone-900">{heading}</h2>
                <p className="mt-2 text-sm leading-6 text-stone-600">{copy}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="bg-stone-950 px-5 py-8 text-stone-400">
        <div className="mx-auto flex max-w-[92rem] flex-col items-center justify-between gap-4 text-center text-sm sm:flex-row sm:text-left">
          <div><p className="font-semibold text-stone-200">Book Corner</p><p className="mt-1">Independent digital books from South Africa.</p></div>
          <p>© {new Date().getFullYear()} newbooks.co.za. All rights reserved.</p>
        </div>
      </footer>

      {selectedBook && <BookModal book={selectedBook} inBasket={basketIds.includes(selectedBook.id)} onAdd={() => addToBasket(selectedBook.id)} onClose={closeBook} />}
      {infoPanel && <InfoModal contact={contact} onClose={() => setInfoPanel(null)} panel={infoPanel} />}
      {basketOpen && (
        <BasketDrawer
          books={basketBooks}
          contact={contact}
          onClose={() => setBasketOpen(false)}
          onOrderCreated={() => setBasketIds([])}
          onRemove={(id) => setBasketIds((current) => current.filter((item) => item !== id))}
          paymentConfig={paymentConfig}
        />
      )}
    </div>
  );
}
