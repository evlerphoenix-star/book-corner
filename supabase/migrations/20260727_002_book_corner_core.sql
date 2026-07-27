-- BOOK CORNER — CORE DATABASE AND SECURITY FOUNDATION
-- Target: Supabase PostgreSQL
-- Creates: books, orders, order_items, admin_users, RLS and Storage policies.
-- Run once in the Book Corner Supabase SQL Editor.

begin;

create extension if not exists pgcrypto;

-- Keep authorization helpers outside the exposed public API schema.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  author text not null,
  short_description text not null default '',
  long_description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  currency_code text not null default 'ZAR' check (currency_code = 'ZAR'),
  cover_path text,
  pdf_path text,
  epub_path text,
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint books_slug_format
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint active_books_are_complete
    check (
      not is_active
      or (
        nullif(trim(coalesce(cover_path, '')), '') is not null
        and (
          nullif(trim(coalesce(pdf_path, '')), '') is not null
          or nullif(trim(coalesce(epub_path, '')), '') is not null
        )
      )
    )
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_reference text not null unique,
  customer_name text not null,
  customer_email text,
  customer_phone text,
  delivery_method text not null
    check (delivery_method in ('EMAIL', 'WHATSAPP')),
  payment_method text not null default 'EFT'
    check (payment_method in ('EFT', 'CASH')),
  payment_reference text not null,
  payment_status text not null default 'PENDING'
    check (payment_status in ('PENDING', 'PAID', 'CANCELLED', 'REFUNDED')),
  fulfilment_status text not null default 'NOT_FULFILLED'
    check (fulfilment_status in ('NOT_FULFILLED', 'PARTIALLY_FULFILLED', 'FULFILLED')),
  total_cents integer not null check (total_cents >= 0),
  currency_code text not null default 'ZAR' check (currency_code = 'ZAR'),
  customer_note text,
  admin_note text,
  paid_at timestamptz,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint order_reference_length
    check (char_length(order_reference) between 8 and 40),
  constraint order_delivery_contact_required
    check (
      (
        delivery_method = 'EMAIL'
        and nullif(trim(coalesce(customer_email, '')), '') is not null
      )
      or
      (
        delivery_method = 'WHATSAPP'
        and nullif(trim(coalesce(customer_phone, '')), '') is not null
      )
    )
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  book_id uuid references public.books(id) on delete set null,
  title_snapshot text not null,
  author_snapshot text not null,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null default 1 check (quantity > 0),
  line_total_cents integer generated always as (unit_price_cents * quantity) stored,
  created_at timestamptz not null default now()
);

create unique index if not exists order_items_one_book_per_order_idx
  on public.order_items (order_id, book_id)
  where book_id is not null;

create index if not exists books_active_sort_idx
  on public.books (is_active, sort_order, created_at desc);

create index if not exists orders_created_at_idx
  on public.orders (created_at desc);

create index if not exists orders_payment_status_idx
  on public.orders (payment_status, created_at desc);

create index if not exists orders_fulfilment_status_idx
  on public.orders (fulfilment_status, created_at desc);

create index if not exists order_items_order_id_idx
  on public.order_items (order_id);

drop trigger if exists set_books_updated_at on public.books;
create trigger set_books_updated_at
before update on public.books
for each row execute function public.set_updated_at();

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create or replace function private.is_book_corner_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_book_corner_admin() from public;
grant execute on function private.is_book_corner_admin() to authenticated;

alter table public.admin_users enable row level security;
alter table public.books enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Explicit table privileges. RLS remains the final authorization gate.
revoke all on public.admin_users from anon;
revoke all on public.orders from anon;
revoke all on public.order_items from anon;

grant select on public.books to anon, authenticated;
grant insert, update, delete on public.books to authenticated;
grant select on public.admin_users to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant all on public.admin_users, public.books, public.orders, public.order_items to service_role;

-- Administrator membership is bootstrapped manually in SQL after the Auth user exists.
drop policy if exists "admins can view admin users" on public.admin_users;
create policy "admins can view admin users"
on public.admin_users
for select
to authenticated
using ((select private.is_book_corner_admin()));

-- Public storefront: only active books.
drop policy if exists "public can view active books" on public.books;
create policy "public can view active books"
on public.books
for select
to anon, authenticated
using (is_active = true);

-- Restricted administrator access to all books and book changes.
drop policy if exists "admins can view all books" on public.books;
create policy "admins can view all books"
on public.books
for select
to authenticated
using ((select private.is_book_corner_admin()));

drop policy if exists "admins can insert books" on public.books;
create policy "admins can insert books"
on public.books
for insert
to authenticated
with check ((select private.is_book_corner_admin()));

drop policy if exists "admins can update books" on public.books;
create policy "admins can update books"
on public.books
for update
to authenticated
using ((select private.is_book_corner_admin()))
with check ((select private.is_book_corner_admin()));

drop policy if exists "admins can delete books" on public.books;
create policy "admins can delete books"
on public.books
for delete
to authenticated
using ((select private.is_book_corner_admin()));

-- Orders are created only by trusted server code using the server-only secret key.
drop policy if exists "admins can view orders" on public.orders;
create policy "admins can view orders"
on public.orders
for select
to authenticated
using ((select private.is_book_corner_admin()));

drop policy if exists "admins can update orders" on public.orders;
create policy "admins can update orders"
on public.orders
for update
to authenticated
using ((select private.is_book_corner_admin()))
with check ((select private.is_book_corner_admin()));

drop policy if exists "admins can view order items" on public.order_items;
create policy "admins can view order items"
on public.order_items
for select
to authenticated
using ((select private.is_book_corner_admin()));

-- Storage buckets. Public covers are readable by customers; paid files stay private.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-covers',
  'book-covers',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-files',
  'book-files',
  false,
  104857600,
  array['application/pdf', 'application/epub+zip']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Public cover reads.
drop policy if exists "public can view book covers" on storage.objects;
create policy "public can view book covers"
on storage.objects
for select
to anon, authenticated
using (bucket_id = 'book-covers');

-- Administrator cover management.
drop policy if exists "admins can upload book covers" on storage.objects;
create policy "admins can upload book covers"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'book-covers'
  and (select private.is_book_corner_admin())
);

drop policy if exists "admins can update book covers" on storage.objects;
create policy "admins can update book covers"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'book-covers'
  and (select private.is_book_corner_admin())
)
with check (
  bucket_id = 'book-covers'
  and (select private.is_book_corner_admin())
);

drop policy if exists "admins can delete book covers" on storage.objects;
create policy "admins can delete book covers"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'book-covers'
  and (select private.is_book_corner_admin())
);

-- Administrator-only paid book files.
drop policy if exists "admins can view private book files" on storage.objects;
create policy "admins can view private book files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'book-files'
  and (select private.is_book_corner_admin())
);

drop policy if exists "admins can upload private book files" on storage.objects;
create policy "admins can upload private book files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'book-files'
  and (select private.is_book_corner_admin())
);

drop policy if exists "admins can update private book files" on storage.objects;
create policy "admins can update private book files"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'book-files'
  and (select private.is_book_corner_admin())
)
with check (
  bucket_id = 'book-files'
  and (select private.is_book_corner_admin())
);

drop policy if exists "admins can delete private book files" on storage.objects;
create policy "admins can delete private book files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'book-files'
  and (select private.is_book_corner_admin())
);

comment on table public.books is 'Digital books sold through Book Corner.';
comment on table public.orders is 'Customer orders with manual EFT or cash reconciliation.';
comment on table public.order_items is 'Historical title and price snapshots for each ordered book.';
comment on table public.admin_users is 'Supabase Auth users allowed to administer Book Corner.';

commit;
