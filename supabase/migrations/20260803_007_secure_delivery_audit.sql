-- BOOK CORNER — SECURE DELIVERY LINKS AND AUDIT TRAIL
-- Creates revocable, expiring customer download links without exposing
-- private Supabase Storage paths or long-lived signed URLs.

begin;

create table if not exists public.order_delivery_links (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  format text not null check (format in ('PDF', 'EPUB')),
  storage_path text not null,
  download_name text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  max_downloads integer not null default 3 check (max_downloads between 1 and 20),
  download_count integer not null default 0 check (download_count >= 0),
  delivered_at timestamptz,
  last_downloaded_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint delivery_download_count_limit check (download_count <= max_downloads)
);

create table if not exists public.order_delivery_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null check (
    event_type in ('LINKS_CREATED', 'LINKS_REVOKED', 'DELIVERY_RECORDED', 'DOWNLOAD_ACCESSED')
  ),
  channel text check (channel is null or channel in ('EMAIL', 'WHATSAPP')),
  recipient text,
  note text,
  metadata jsonb not null default '{}'::jsonb,
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint delivery_event_note_length check (note is null or char_length(note) <= 1000)
);

create index if not exists order_delivery_links_order_idx
  on public.order_delivery_links (order_id, created_at desc);

create index if not exists order_delivery_links_token_idx
  on public.order_delivery_links (token_hash);

create unique index if not exists order_delivery_links_one_current_format_idx
  on public.order_delivery_links (order_id, order_item_id, format)
  where revoked_at is null;

create index if not exists order_delivery_events_order_idx
  on public.order_delivery_events (order_id, created_at desc);

alter table public.order_delivery_links enable row level security;
alter table public.order_delivery_events enable row level security;

revoke all on public.order_delivery_links from public, anon, authenticated;
revoke all on public.order_delivery_events from public, anon, authenticated;

grant select on public.order_delivery_links to authenticated;
grant select on public.order_delivery_events to authenticated;
grant all on public.order_delivery_links, public.order_delivery_events to service_role;

drop policy if exists "admins can view delivery links" on public.order_delivery_links;
create policy "admins can view delivery links"
on public.order_delivery_links
for select
to authenticated
using ((select private.is_book_corner_admin()));

drop policy if exists "admins can view delivery events" on public.order_delivery_events;
create policy "admins can view delivery events"
on public.order_delivery_events
for select
to authenticated
using ((select private.is_book_corner_admin()));

create or replace function public.create_book_corner_delivery_links(
  p_order_id uuid,
  p_expires_hours integer default 24,
  p_max_downloads integer default 3
)
returns table (
  link_id uuid,
  order_item_id uuid,
  title text,
  format text,
  token text,
  expires_at timestamptz,
  max_downloads integer
)
language plpgsql
security definer
set search_path = public, private, pg_catalog
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_token text;
  v_token_hash text;
  v_link_id uuid;
  v_expiry timestamptz;
  v_download_name text;
  v_created_count integer := 0;
  v_revoked_count integer := 0;
begin
  if not (select private.is_book_corner_admin()) then
    raise exception 'administrator access required' using errcode = '42501';
  end if;

  if p_expires_hours < 1 or p_expires_hours > 168 then
    raise exception 'expiry must be between 1 and 168 hours' using errcode = 'P0001';
  end if;

  if p_max_downloads < 1 or p_max_downloads > 20 then
    raise exception 'maximum downloads must be between 1 and 20' using errcode = 'P0001';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  if v_order.payment_status <> 'PAID' then
    raise exception 'delivery links require a paid order' using errcode = 'P0001';
  end if;

  update public.order_delivery_links
  set revoked_at = now()
  where order_id = p_order_id
    and revoked_at is null;

  get diagnostics v_revoked_count = row_count;

  if v_revoked_count > 0 then
    insert into public.order_delivery_events (
      order_id, event_type, metadata, actor_user_id
    ) values (
      p_order_id,
      'LINKS_REVOKED',
      jsonb_build_object('reason', 'regenerated', 'count', v_revoked_count),
      auth.uid()
    );
  end if;

  v_expiry := now() + make_interval(hours => p_expires_hours);

  for v_item in
    select
      oi.id as item_id,
      oi.title_snapshot,
      b.pdf_path,
      b.epub_path
    from public.order_items oi
    join public.books b on b.id = oi.book_id
    where oi.order_id = p_order_id
    order by oi.created_at, oi.id
  loop
    if nullif(btrim(coalesce(v_item.pdf_path, '')), '') is not null then
      v_token := encode(gen_random_bytes(32), 'hex');
      v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
      v_download_name := regexp_replace(v_item.title_snapshot, '[^A-Za-z0-9._ -]+', '', 'g');
      v_download_name := regexp_replace(btrim(v_download_name), '[[:space:]]+', '-', 'g');
      v_download_name := coalesce(nullif(v_download_name, ''), 'book') || '.pdf';

      insert into public.order_delivery_links (
        order_id, order_item_id, format, storage_path, download_name,
        token_hash, expires_at, max_downloads, created_by
      ) values (
        p_order_id, v_item.item_id, 'PDF', v_item.pdf_path, v_download_name,
        v_token_hash, v_expiry, p_max_downloads, auth.uid()
      ) returning id into v_link_id;

      link_id := v_link_id;
      order_item_id := v_item.item_id;
      title := v_item.title_snapshot;
      format := 'PDF';
      token := v_token;
      expires_at := v_expiry;
      max_downloads := p_max_downloads;
      v_created_count := v_created_count + 1;
      return next;
    end if;

    if nullif(btrim(coalesce(v_item.epub_path, '')), '') is not null then
      v_token := encode(gen_random_bytes(32), 'hex');
      v_token_hash := encode(digest(v_token, 'sha256'), 'hex');
      v_download_name := regexp_replace(v_item.title_snapshot, '[^A-Za-z0-9._ -]+', '', 'g');
      v_download_name := regexp_replace(btrim(v_download_name), '[[:space:]]+', '-', 'g');
      v_download_name := coalesce(nullif(v_download_name, ''), 'book') || '.epub';

      insert into public.order_delivery_links (
        order_id, order_item_id, format, storage_path, download_name,
        token_hash, expires_at, max_downloads, created_by
      ) values (
        p_order_id, v_item.item_id, 'EPUB', v_item.epub_path, v_download_name,
        v_token_hash, v_expiry, p_max_downloads, auth.uid()
      ) returning id into v_link_id;

      link_id := v_link_id;
      order_item_id := v_item.item_id;
      title := v_item.title_snapshot;
      format := 'EPUB';
      token := v_token;
      expires_at := v_expiry;
      max_downloads := p_max_downloads;
      v_created_count := v_created_count + 1;
      return next;
    end if;
  end loop;

  if v_created_count = 0 then
    raise exception 'no private PDF or EPUB files are available for this order' using errcode = 'P0002';
  end if;

  insert into public.order_delivery_events (
    order_id, event_type, metadata, actor_user_id
  ) values (
    p_order_id,
    'LINKS_CREATED',
    jsonb_build_object(
      'count', v_created_count,
      'expires_at', v_expiry,
      'max_downloads', p_max_downloads
    ),
    auth.uid()
  );
end;
$$;

create or replace function public.revoke_book_corner_delivery_links(
  p_order_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_catalog
as $$
declare
  v_count integer := 0;
begin
  if not (select private.is_book_corner_admin()) then
    raise exception 'administrator access required' using errcode = '42501';
  end if;

  if not exists (select 1 from public.orders where id = p_order_id) then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  update public.order_delivery_links
  set revoked_at = now()
  where order_id = p_order_id
    and revoked_at is null;

  get diagnostics v_count = row_count;

  if v_count > 0 then
    insert into public.order_delivery_events (
      order_id, event_type, metadata, actor_user_id
    ) values (
      p_order_id,
      'LINKS_REVOKED',
      jsonb_build_object('reason', 'manual', 'count', v_count),
      auth.uid()
    );
  end if;

  return v_count;
end;
$$;

create or replace function public.record_book_corner_delivery(
  p_order_id uuid,
  p_channel text,
  p_recipient text,
  p_note text default null
)
returns table (
  fulfilment_status text,
  fulfilled_at timestamptz
)
language plpgsql
security definer
set search_path = public, private, pg_catalog
as $$
declare
  v_order public.orders%rowtype;
  v_channel text := upper(btrim(coalesce(p_channel, '')));
  v_recipient text := btrim(coalesce(p_recipient, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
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

  if v_order.payment_status <> 'PAID' then
    raise exception 'only paid orders can be delivered' using errcode = 'P0001';
  end if;

  if v_channel not in ('EMAIL', 'WHATSAPP') then
    raise exception 'delivery channel must be EMAIL or WHATSAPP' using errcode = 'P0001';
  end if;

  if v_recipient = '' or char_length(v_recipient) > 320 then
    raise exception 'a valid delivery recipient is required' using errcode = 'P0001';
  end if;

  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'delivery note is too long' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.order_delivery_links l
    where l.order_id = p_order_id
      and l.revoked_at is null
      and l.expires_at > now()
      and l.download_count < l.max_downloads
  ) then
    raise exception 'no active delivery links exist for this order' using errcode = 'P0001';
  end if;

  update public.order_delivery_links
  set delivered_at = coalesce(delivered_at, now())
  where order_id = p_order_id
    and revoked_at is null
    and expires_at > now();

  update public.orders
  set fulfilment_status = 'FULFILLED'
  where id = p_order_id;

  insert into public.order_delivery_events (
    order_id, event_type, channel, recipient, note, actor_user_id
  ) values (
    p_order_id, 'DELIVERY_RECORDED', v_channel, v_recipient, v_note, auth.uid()
  );

  return query
  select o.fulfilment_status, o.fulfilled_at
  from public.orders o
  where o.id = p_order_id;
end;
$$;

create or replace function public.consume_book_corner_delivery_token(
  p_token_hash text
)
returns table (
  storage_path text,
  download_name text,
  format text,
  order_reference text,
  title text
)
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_link_id uuid;
  v_order_id uuid;
  v_storage_path text;
  v_download_name text;
  v_format text;
  v_download_count integer;
  v_order_reference text;
  v_title text;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  select
    l.id,
    l.order_id,
    l.storage_path,
    l.download_name,
    l.format,
    l.download_count,
    o.order_reference,
    oi.title_snapshot
  into
    v_link_id,
    v_order_id,
    v_storage_path,
    v_download_name,
    v_format,
    v_download_count,
    v_order_reference,
    v_title
  from public.order_delivery_links l
  join public.orders o on o.id = l.order_id
  join public.order_items oi on oi.id = l.order_item_id
  where l.token_hash = lower(p_token_hash)
    and l.revoked_at is null
    and l.expires_at > now()
    and l.download_count < l.max_downloads
    and o.payment_status = 'PAID'
  for update of l;

  if not found then
    return;
  end if;

  update public.order_delivery_links
  set download_count = download_count + 1,
      last_downloaded_at = now()
  where id = v_link_id;

  insert into public.order_delivery_events (
    order_id, event_type, metadata
  ) values (
    v_order_id,
    'DOWNLOAD_ACCESSED',
    jsonb_build_object(
      'link_id', v_link_id,
      'format', v_format,
      'download_number', v_download_count + 1
    )
  );

  storage_path := v_storage_path;
  download_name := v_download_name;
  format := v_format;
  order_reference := v_order_reference;
  title := v_title;
  return next;
end;
$$;

revoke all on function public.create_book_corner_delivery_links(uuid, integer, integer)
  from public, anon;
revoke all on function public.revoke_book_corner_delivery_links(uuid)
  from public, anon;
revoke all on function public.record_book_corner_delivery(uuid, text, text, text)
  from public, anon;
revoke all on function public.consume_book_corner_delivery_token(text)
  from public, anon, authenticated;

grant execute on function public.create_book_corner_delivery_links(uuid, integer, integer)
  to authenticated;
grant execute on function public.revoke_book_corner_delivery_links(uuid)
  to authenticated;
grant execute on function public.record_book_corner_delivery(uuid, text, text, text)
  to authenticated;
grant execute on function public.consume_book_corner_delivery_token(text)
  to service_role;

comment on table public.order_delivery_links
  is 'Revocable, expiring Book Corner download authorisations. Raw tokens are never stored.';
comment on table public.order_delivery_events
  is 'Administrative and customer-access audit trail for digital delivery.';
comment on function public.consume_book_corner_delivery_token(text)
  is 'Atomically validates and consumes one customer download authorisation.';

commit;

notify pgrst, 'reload schema';
