-- BOOK CORNER — VERIFY SECURE DELIVERY CRYPTOGRAPHY REPAIR
-- Read-only. Does not create, update or delete data.

with crypto as (
  select n.nspname as schema_name
  from pg_extension e
  join pg_namespace n
    on n.oid = e.extnamespace
  where e.extname = 'pgcrypto'
)
select
  schema_name as pgcrypto_schema,

  to_regprocedure(
    format('%I.gen_random_bytes(integer)', schema_name)
  ) is not null as random_bytes_available,

  position(
    format('%I.gen_random_bytes(32)', schema_name)
    in pg_get_functiondef(
      'public.create_book_corner_delivery_links(uuid,integer,integer)'::regprocedure
    )
  ) > 0 as random_bytes_fix,

  position(
    format('%I.digest(v_token, ''sha256'')', schema_name)
    in pg_get_functiondef(
      'public.create_book_corner_delivery_links(uuid,integer,integer)'::regprocedure
    )
  ) > 0 as digest_fix
from crypto;
