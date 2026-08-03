-- BOOK CORNER — SECURE MANUAL ORDER WORKFLOW
-- Adds EFT/cash order capture, server-side totals, controlled status transitions,
-- and auditable timestamps for payment and fulfilment.

begin;

create unique index if not exists orders_payment_reference_idx
  on public.orders (payment_reference);

create or replace function private.apply_book_corner_order_timestamps()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if new.payment_status = 'PAID' and old.payment_status is distinct from 'PAID' then
    new.paid_at := coalesce(new.paid_at, now());
  elsif new.payment_status in ('PENDING', 'CANCELLED') then
    new.paid_at := null;
  end if;

  if new.fulfilment_status = 'FULFILLED' and old.fulfilment_status is distinct from 'FULFILLED' then
    if new.payment_status <> 'PAID' then
      raise exception 'Only paid orders can be fulfilled' using errcode = 'P0001';
    end if;
    new.fulfilled_at := coalesce(new.fulfilled_at, now());
  elsif new.fulfilment_status = 'NOT_FULFILLED' then
    new.fulfilled_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists apply_book_corner_order_timestamps on public.orders;
create trigger apply_book_corner_order_timestamps
before update on public.orders
for each row execute function private.apply_book_corner_order_timestamps();

drop function if exists public.create_book_corner_order(
  uuid,
  text,
  text,
  text,
  text,
  text,
  jsonb
);

drop function if exists public.create_book_corner_order(
  uuid,
  text,
  text,
  text,
  text,
  text,
  text,
  jsonb
);

create function public.create_book_corner_order(
  p_checkout_request_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_delivery_method text,
  p_payment_method text,
  p_customer_note text,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_reference text,
  payment_reference text,
  payment_method text,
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
  v_existing_order public.orders%rowtype;
  v_item_count integer;
  v_item jsonb;
  v_book_id uuid;
  v_quantity integer;
  v_book public.books%rowtype;
  v_total_cents integer := 0;
  v_order_id uuid;
  v_order_reference text;
  v_payment_reference text;
  v_delivery_method text;
  v_payment_method text;
  v_customer_name text;
  v_customer_email text;
  v_customer_phone text;
  v_customer_note text;
  v_line_total_cents integer;
  v_book_id_text text;
  v_book_ids text[] := array[]::text[];
begin
  if p_checkout_request_id is null then
    raise exception 'checkout_request_id is required' using errcode = 'P0001';
  end if;

  v_customer_name := btrim(coalesce(p_customer_name, ''));
  if v_customer_name = '' then
    raise exception 'customer_name is required' using errcode = 'P0001';
  end if;
  if length(v_customer_name) > 120 then
    raise exception 'customer_name is too long' using errcode = 'P0001';
  end if;

  v_customer_email := nullif(btrim(coalesce(p_customer_email, '')), '');
  v_customer_phone := nullif(btrim(coalesce(p_customer_phone, '')), '');
  v_customer_note := nullif(btrim(coalesce(p_customer_note, '')), '');

  if v_customer_note is not null and length(v_customer_note) > 1000 then
    raise exception 'customer_note is too long' using errcode = 'P0001';
  end if;

  v_delivery_method := upper(btrim(coalesce(p_delivery_method, '')));
  if v_delivery_method not in ('EMAIL', 'WHATSAPP') then
    raise exception 'delivery_method must be EMAIL or WHATSAPP' using errcode = 'P0001';
  end if;
  if v_delivery_method = 'EMAIL' and v_customer_email is null then
    raise exception 'customer email is required for EMAIL delivery' using errcode = 'P0001';
  end if;
  if v_delivery_method = 'WHATSAPP' and v_customer_phone is null then
    raise exception 'customer phone is required for WHATSAPP delivery' using errcode = 'P0001';
  end if;

  v_payment_method := upper(btrim(coalesce(p_payment_method, '')));
  if v_payment_method not in ('EFT', 'CASH') then
    raise exception 'payment_method must be EFT or CASH' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be a JSON array' using errcode = 'P0001';
  end if;

  v_item_count := jsonb_array_length(p_items);
  if v_item_count < 1 or v_item_count > 20 then
    raise exception 'order must contain between 1 and 20 items' using errcode = 'P0001';
  end if;

  select * into v_existing_order
  from public.orders
  where checkout_request_id = p_checkout_request_id
  limit 1;

  if found then
    return query
      select
        v_existing_order.id,
        v_existing_order.order_reference,
        v_existing_order.payment_reference,
        v_existing_order.payment_method,
        v_existing_order.total_cents,
        v_existing_order.payment_status,
        v_existing_order.fulfilment_status,
        v_existing_order.created_at;
    return;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'each item must be an object' using errcode = 'P0001';
    end if;
    if not (v_item ? 'book_id') or not (v_item ? 'quantity') then
      raise exception 'each item must include book_id and quantity' using errcode = 'P0001';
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

    begin
      v_quantity := (v_item->>'quantity')::integer;
    exception when invalid_text_representation then
      raise exception 'quantity must be an integer' using errcode = 'P0001';
    end;

    if v_quantity < 1 or v_quantity > 20 then
      raise exception 'quantity must be between 1 and 20' using errcode = 'P0001';
    end if;

    select * into v_book
    from public.books
    where id = v_book_id
    limit 1;

    if not found or not v_book.is_active then
      raise exception 'book is unavailable' using errcode = 'P0002';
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
    exit when not exists (select 1 from public.orders where order_reference = v_order_reference);
  end loop;

  loop
    v_payment_reference := case
      when v_payment_method = 'EFT' then 'BCEFT-'
      else 'BCCASH-'
    end || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from public.orders where payment_reference = v_payment_reference);
  end loop;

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
  ) values (
    v_order_reference,
    v_customer_name,
    v_customer_email,
    v_customer_phone,
    v_delivery_method,
    v_payment_method,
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
    select * into v_existing_order
    from public.orders
    where checkout_request_id = p_checkout_request_id
    limit 1;

    if not found then
      raise exception 'unable to create order' using errcode = 'P0003';
    end if;

    return query
      select
        v_existing_order.id,
        v_existing_order.order_reference,
        v_existing_order.payment_reference,
        v_existing_order.payment_method,
        v_existing_order.total_cents,
        v_existing_order.payment_status,
        v_existing_order.fulfilment_status,
        v_existing_order.created_at;
    return;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_book_id := (v_item->>'book_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;

    select * into v_book from public.books where id = v_book_id limit 1;

    insert into public.order_items (
      order_id,
      book_id,
      title_snapshot,
      author_snapshot,
      unit_price_cents,
      quantity
    ) values (
      v_order_id,
      v_book_id,
      v_book.title,
      v_book.author,
      v_book.price_cents,
      v_quantity
    );
  end loop;

  return query
    select
      o.id,
      o.order_reference,
      o.payment_reference,
      o.payment_method,
      o.total_cents,
      o.payment_status,
      o.fulfilment_status,
      o.created_at
    from public.orders o
    where o.id = v_order_id;
end;
$$;

revoke all on function public.create_book_corner_order(
  uuid,
  text,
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
  text,
  jsonb
) to service_role;

create or replace function public.transition_book_corner_order(
  p_order_id uuid,
  p_action text
)
returns table (
  payment_status text,
  fulfilment_status text,
  paid_at timestamptz,
  fulfilled_at timestamptz
)
language plpgsql
security invoker
set search_path = public, private, pg_catalog
as $$
declare
  v_order public.orders%rowtype;
  v_action text := upper(btrim(coalesce(p_action, '')));
begin
  if not (select private.is_book_corner_admin()) then
    raise exception 'administrator access required' using errcode = '42501';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  case v_action
    when 'MARK_PAID' then
      if v_order.payment_status <> 'PENDING' then
        raise exception 'only pending orders can be marked paid' using errcode = 'P0001';
      end if;
      update public.orders set payment_status = 'PAID' where id = p_order_id;

    when 'MARK_PENDING' then
      if v_order.payment_status <> 'PAID' or v_order.fulfilment_status <> 'NOT_FULFILLED' then
        raise exception 'only paid, unfulfilled orders can return to pending' using errcode = 'P0001';
      end if;
      update public.orders set payment_status = 'PENDING' where id = p_order_id;

    when 'CANCEL' then
      if v_order.payment_status <> 'PENDING' then
        raise exception 'only pending orders can be cancelled' using errcode = 'P0001';
      end if;
      update public.orders set payment_status = 'CANCELLED' where id = p_order_id;

    when 'REFUND' then
      if v_order.payment_status <> 'PAID' then
        raise exception 'only paid orders can be refunded' using errcode = 'P0001';
      end if;
      update public.orders set payment_status = 'REFUNDED' where id = p_order_id;

    when 'MARK_FULFILLED' then
      if v_order.payment_status <> 'PAID' or v_order.fulfilment_status = 'FULFILLED' then
        raise exception 'only paid, unfulfilled orders can be fulfilled' using errcode = 'P0001';
      end if;
      update public.orders set fulfilment_status = 'FULFILLED' where id = p_order_id;

    when 'REOPEN_FULFILMENT' then
      if v_order.fulfilment_status <> 'FULFILLED' then
        raise exception 'only fulfilled orders can be reopened' using errcode = 'P0001';
      end if;
      update public.orders set fulfilment_status = 'NOT_FULFILLED' where id = p_order_id;

    else
      raise exception 'unsupported order action' using errcode = 'P0001';
  end case;

  return query
  select o.payment_status, o.fulfilment_status, o.paid_at, o.fulfilled_at
  from public.orders o
  where o.id = p_order_id;
end;
$$;

revoke all on function public.transition_book_corner_order(uuid, text) from public, anon;
grant execute on function public.transition_book_corner_order(uuid, text) to authenticated;

comment on function public.create_book_corner_order(uuid, text, text, text, text, text, text, jsonb)
  is 'Creates an idempotent manual EFT or cash order using authoritative active-book prices.';
comment on function public.transition_book_corner_order(uuid, text)
  is 'Applies controlled administrator-only payment and fulfilment transitions.';

commit;
