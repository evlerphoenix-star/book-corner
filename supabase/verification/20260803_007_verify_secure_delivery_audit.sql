-- BOOK CORNER — VERIFY SECURE DELIVERY AND AUDIT FOUNDATION
-- Read-only. Does not create, update or delete data.

with checks(sort_order, check_name, passed) as (
  values
    (1, 'Delivery links table installed', to_regclass('public.order_delivery_links') is not null),
    (2, 'Delivery events table installed', to_regclass('public.order_delivery_events') is not null),
    (3, 'Delivery token hash is unique', to_regclass('public.order_delivery_links_token_hash_key') is not null),
    (4, 'Create delivery links RPC installed', to_regprocedure('public.create_book_corner_delivery_links(uuid,integer,integer)') is not null),
    (5, 'Revoke delivery links RPC installed', to_regprocedure('public.revoke_book_corner_delivery_links(uuid)') is not null),
    (6, 'Record delivery RPC installed', to_regprocedure('public.record_book_corner_delivery(uuid,text,text,text)') is not null),
    (7, 'Consume delivery token RPC installed', to_regprocedure('public.consume_book_corner_delivery_token(text)') is not null),
    (8, 'Delivery token RPC restricted to service role', not has_function_privilege('anon', 'public.consume_book_corner_delivery_token(text)', 'EXECUTE')),
    (9, 'Delivery links RLS enabled', coalesce((select relrowsecurity from pg_class where oid = 'public.order_delivery_links'::regclass), false)),
    (10, 'Delivery events RLS enabled', coalesce((select relrowsecurity from pg_class where oid = 'public.order_delivery_events'::regclass), false))
)
select check_name, case when passed then 'PASS' else 'FAIL' end as status
from checks
order by sort_order;
