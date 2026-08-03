-- BOOK CORNER — SECURE DELIVERY CRYPTOGRAPHY REPAIR
-- Ensures the delivery-link function calls pgcrypto functions through
-- the schema in which the extension is actually installed.
--
-- Safe and repeatable:
-- - Does not delete books, orders, files or delivery records.
-- - Exits without change if the repair is already installed.

do $hotfix$
declare
  function_signature regprocedure :=
    'public.create_book_corner_delivery_links(uuid,integer,integer)'::regprocedure;

  pgcrypto_schema text;
  original_definition text;
  corrected_definition text;
begin
  select n.nspname
  into pgcrypto_schema
  from pg_extension e
  join pg_namespace n
    on n.oid = e.extnamespace
  where e.extname = 'pgcrypto';

  if pgcrypto_schema is null then
    raise exception 'The pgcrypto extension is not installed.';
  end if;

  select pg_get_functiondef(function_signature)
  into original_definition;

  -- Exit safely if this repair has already been applied.
  if position(
       format('%I.gen_random_bytes(32)', pgcrypto_schema)
       in original_definition
     ) > 0
     and position(
       format('%I.digest(v_token, ''sha256'')', pgcrypto_schema)
       in original_definition
     ) > 0 then
    return;
  end if;

  if position(
       'encode(gen_random_bytes(32), ''hex'')'
       in original_definition
     ) = 0 then
    raise exception
      'Expected gen_random_bytes call was not found. No changes were applied.';
  end if;

  if position(
       'encode(digest(v_token, ''sha256''), ''hex'')'
       in original_definition
     ) = 0 then
    raise exception
      'Expected digest call was not found. No changes were applied.';
  end if;

  corrected_definition := replace(
    original_definition,
    'encode(gen_random_bytes(32), ''hex'')',
    format(
      'encode(%I.gen_random_bytes(32), ''hex'')',
      pgcrypto_schema
    )
  );

  corrected_definition := replace(
    corrected_definition,
    'encode(digest(v_token, ''sha256''), ''hex'')',
    format(
      'encode(%I.digest(v_token, ''sha256''), ''hex'')',
      pgcrypto_schema
    )
  );

  execute corrected_definition;
end
$hotfix$;

notify pgrst, 'reload schema';
