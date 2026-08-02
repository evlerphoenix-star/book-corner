-- BOOK CORNER — SECURE CHECKOUT CREATION FOUNDATION
-- Adds idempotent server-side order creation support for the existing books/orders/order_items schema.

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_checkout_request_id_idx
  on public.orders (checkout_request_id)
  where checkout_request_id is not null;

create or replace function public.create_book_corner_order(
  p_checkout_request_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_delivery_method text,
  p_customer_note text,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_reference text,
  total_cents integer,
  payment_status text,
  fulfilment_status text,
  created_at timestamptz
)
language plpgsql
security invoker
set search_path = public, private, pg_catalog
as $$
declare
  v_existing_order_id uuid;
  v_existing_order_reference text;
  v_existing_total_cents integer;
  v_existing_payment_status text;
  v_existing_fulfilment_status text;
  v_existing_created_at timestamptz;
  v_item_count integer;
  v_item jsonb;
  v_book_id uuid;
  v_quantity integer;
  v_book record;
  v_total_cents integer := 0;
  v_order_id uuid;
  v_order_reference text;
  v_payment_reference text;
  v_delivery_method text;
  v_customer_name text;
  v_customer_email text;
  v_customer_phone text;
  v_customer_note text;
  v_title text;
  v_author text;
  v_unit_price_cents integer;
  v_line_total_cents integer;
  v_book_id_text text;
  v_book_ids text[] := array[]::text[];
begin
  if p_checkout_request_id is null then
    raise exception 'checkout_request_id is required' using errcode = 'P0001';
  end if;

  if p_customer_name is null or btrim(coalesce(p_customer_name, '')) = '' then
    raise exception 'customer_name is required' using errcode = 'P0001';
  end if;

  v_customer_name := btrim(p_customer_name);
  if length(v_customer_name) > 120 then
    raise exception 'customer_name is too long' using errcode = 'P0001';
  end if;

  v_customer_note := nullif(btrim(coalesce(p_customer_note, '')), '');
  if v_customer_note is not null and length(v_customer_note) > 1000 then
    raise exception 'customer_note is too long' using errcode = 'P0001';
  end if;

  if p_delivery_method is null then
    raise exception 'delivery_method is required' using errcode = 'P0001';
  end if;

  v_delivery_method := upper(trim(p_delivery_method));
  if v_delivery_method not in ('EMAIL', 'WHATSAPP') then
    raise exception 'delivery_method must be EMAIL or WHATSAPP' using errcode = 'P0001';
  end if;

  if v_delivery_method = 'EMAIL' then
    if p_customer_email is null or btrim(coalesce(p_customer_email, '')) = '' then
      raise exception 'customer email is required for EMAIL delivery' using errcode = 'P0001';
    end if;
    v_customer_email := btrim(p_customer_email);
    v_customer_phone := null;
  else
    if p_customer_phone is null or btrim(coalesce(p_customer_phone, '')) = '' then
      raise exception 'customer phone is required for WHATSAPP delivery' using errcode = 'P0001';
    end if;
    v_customer_email := null;
    v_customer_phone := btrim(p_customer_phone);
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be a JSON array' using errcode = 'P0001';
  end if;

  v_item_count := jsonb_array_length(p_items);
  if v_item_count is null or v_item_count = 0 then
    raise exception 'order must contain at least one item' using errcode = 'P0001';
  end if;

  if v_item_count > 20 then
    raise exception 'too many items in order' using errcode = 'P0001';
  end if;

  select o.id, o.order_reference, o.total_cents, o.payment_status, o.fulfilment_status, o.created_at
    into v_existing_order_id, v_existing_order_reference, v_existing_total_cents, v_existing_payment_status, v_existing_fulfilment_status, v_existing_created_at
    from public.orders as o
    where o.checkout_request_id = p_checkout_request_id
    limit 1;

  if found then
    return query
      select
        v_existing_order_id,
        v_existing_order_reference,
        v_existing_total_cents,
        v_existing_payment_status,
        v_existing_fulfilment_status,
        v_existing_created_at;
    return;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'each item must be an object' using errcode = 'P0001';
    end if;

    if not (v_item ? 'book_id') then
      raise exception 'each item must include book_id' using errcode = 'P0001';
    end if;

    if not (v_item ? 'quantity') then
      raise exception 'each item must include quantity' using errcode = 'P0001';
    end if;

    if jsonb_typeof(v_item->'book_id') <> 'string' then
      raise exception 'book_id must be a string' using errcode = 'P0001';
    end if;

    begin
      v_book_id := (v_item->>'book_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'book_id must be a valid UUID' using errcode = 'P0001';
    end;

    v_book_id_text := v_item->>'book_id';
    if v_book_ids @> array[v_book_id_text] then
      raise exception 'duplicate book_id values are not allowed' using errcode = 'P0001';
    end if;

    if jsonb_typeof(v_item->'quantity') <> 'number' then
      raise exception 'quantity must be an integer' using errcode = 'P0001';
    end if;

    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity <= 0 or v_quantity > 20 then
      raise exception 'quantity must be between 1 and 20' using errcode = 'P0001';
    end if;

    select * into v_book
      from public.books
      where id = v_book_id
      limit 1;

    if not found then
      raise exception 'book does not exist' using errcode = 'P0002';
    end if;

    if not v_book.is_active then
      raise exception 'book is not active' using errcode = 'P0002';
    end if;

    if v_book.price_cents > 2147483647 / v_quantity then
      raise exception 'line total exceeds supported size' using errcode = 'P0001';
    end if;

    v_line_total_cents := v_book.price_cents * v_quantity;
    if v_total_cents > 2147483647 - v_line_total_cents then
      raise exception 'order total exceeds supported size' using errcode = 'P0001';
    end if;

    v_total_cents := v_total_cents + v_line_total_cents;
    v_book_ids := array_append(v_book_ids, v_book_id_text);
  end loop;

  loop
    v_order_reference := 'BC-' || to_char(current_date, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.orders as o where o.order_reference = v_order_reference);
  end loop;

  v_payment_reference := 'MANUAL-EFT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.orders (
    order_reference,
    customer_name,
    customer_email,
    customer_phone,
    delivery_method,
    payment_method,
    payment_reference,
    payment_status,
    fulfilment_status,
    total_cents,
    currency_code,
    customer_note,
    checkout_request_id
  )
  values (
    v_order_reference,
    v_customer_name,
    v_customer_email,
    v_customer_phone,
    v_delivery_method,
    'EFT',
    v_payment_reference,
    'PENDING',
    'NOT_FULFILLED',
    v_total_cents,
    'ZAR',
    v_customer_note,
    p_checkout_request_id
  )
  on conflict (checkout_request_id)
  where checkout_request_id is not null
  do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select o.id, o.order_reference, o.total_cents, o.payment_status, o.fulfilment_status, o.created_at
      into v_existing_order_id, v_existing_order_reference, v_existing_total_cents, v_existing_payment_status, v_existing_fulfilment_status, v_existing_created_at
      from public.orders as o
      where o.checkout_request_id = p_checkout_request_id
      limit 1;

    if not found then
      raise exception 'unable to create order' using errcode = 'P0003';
    end if;

    return query
      select
        v_existing_order_id,
        v_existing_order_reference,
        v_existing_total_cents,
        v_existing_payment_status,
        v_existing_fulfilment_status,
        v_existing_created_at;
    return;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      continue;
    end if;

    v_book_id := (v_item->>'book_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;

    select title, author, price_cents into v_book
      from public.books
      where id = v_book_id
      limit 1;

    v_title := v_book.title;
    v_author := v_book.author;
    v_unit_price_cents := v_book.price_cents;

    insert into public.order_items (
      order_id,
      book_id,
      title_snapshot,
      author_snapshot,
      unit_price_cents,
      quantity
    )
    values (
      v_order_id,
      v_book_id,
      v_title,
      v_author,
      v_unit_price_cents,
      v_quantity
    );
  end loop;

  return query
    select
      v_order_id,
      v_order_reference,
      v_total_cents,
      'PENDING',
      'NOT_FULFILLED',
      now();
end;
$$;

revoke all on function public.create_book_corner_order(
  uuid,
  text,
  text,
  text,
  text,
  text,
  jsonb
) from public, anon, authenticated;

grant execute on function public.create_book_corner_order(
  uuid,
  text,
  text,
  text,
  text,
  text,
  jsonb
) to service_role;

commit;
