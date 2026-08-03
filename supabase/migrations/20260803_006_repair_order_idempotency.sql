-- BOOK CORNER — ORDER IDEMPOTENCY AND REFERENCE REPAIR
-- Adds the missing checkout request identifier and removes ambiguous
-- order/payment reference lookups from the order-creation function.

begin;

alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_checkout_request_id_idx
  on public.orders (checkout_request_id)
  where checkout_request_id is not null;

commit;

do $hotfix$
declare
  function_signature regprocedure :=
    'public.create_book_corner_order(uuid,text,text,text,text,text,text,jsonb)'::regprocedure;

  original_definition text;
  corrected_definition text;
begin
  select pg_get_functiondef(function_signature)
  into original_definition;

  -- The repair may already exist on databases where the emergency hotfix ran.
  if position('candidate_order.order_reference' in original_definition) > 0
     and position('candidate_payment.payment_reference' in original_definition) > 0 then
    return;
  end if;

  if position(
    'not exists (select 1 from public.orders where order_reference = v_order_reference)'
    in original_definition
  ) = 0 then
    raise exception
      'Expected order-reference code was not found. No function changes were applied.';
  end if;

  if position(
    'not exists (select 1 from public.orders where payment_reference = v_payment_reference)'
    in original_definition
  ) = 0 then
    raise exception
      'Expected payment-reference code was not found. No function changes were applied.';
  end if;

  corrected_definition := replace(
    original_definition,
    'not exists (select 1 from public.orders where order_reference = v_order_reference)',
    'not exists (
      select 1
      from public.orders as candidate_order
      where candidate_order.order_reference = v_order_reference
    )'
  );

  corrected_definition := replace(
    corrected_definition,
    'not exists (select 1 from public.orders where payment_reference = v_payment_reference)',
    'not exists (
      select 1
      from public.orders as candidate_payment
      where candidate_payment.payment_reference = v_payment_reference
    )'
  );

  execute corrected_definition;
end
$hotfix$;

notify pgrst, 'reload schema';
