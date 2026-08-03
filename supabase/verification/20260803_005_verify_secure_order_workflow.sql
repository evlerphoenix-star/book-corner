-- BOOK CORNER — READ-ONLY PHASE 6 VERIFICATION

with checks as (
  select 1 as sort_order, 'Unique payment references' as check_name,
    to_regclass('public.orders_payment_reference_idx') is not null as passed
  union all
  select 2, 'Eight-argument order RPC installed',
    to_regprocedure('public.create_book_corner_order(uuid,text,text,text,text,text,text,jsonb)') is not null
  union all
  select 3, 'Old order RPC removed',
    to_regprocedure('public.create_book_corner_order(uuid,text,text,text,text,text,jsonb)') is null
  union all
  select 4, 'Admin transition RPC installed',
    to_regprocedure('public.transition_book_corner_order(uuid,text)') is not null
  union all
  select 5, 'Order timestamp trigger installed',
    exists (
      select 1 from pg_trigger
      where tgname = 'apply_book_corner_order_timestamps'
        and not tgisinternal
    )
)
select check_name, case when passed then 'PASS' else 'FAIL' end as status
from checks
order by sort_order;
