-- BOOK CORNER — VERIFY ORDER IDEMPOTENCY REPAIR
-- Read-only. Does not create, update or delete data.

select
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'orders'
      and column_name = 'checkout_request_id'
  ) as checkout_request_column,

  to_regclass('public.orders_checkout_request_id_idx') is not null
    as checkout_request_index,

  position(
    'candidate_order.order_reference'
    in pg_get_functiondef(
      'public.create_book_corner_order(uuid,text,text,text,text,text,text,jsonb)'::regprocedure
    )
  ) > 0 as order_reference_fix,

  position(
    'candidate_payment.payment_reference'
    in pg_get_functiondef(
      'public.create_book_corner_order(uuid,text,text,text,text,text,text,jsonb)'::regprocedure
    )
  ) > 0 as payment_reference_fix;
