# Local checkout verification report

## Environment

- Supabase CLI version: 2.111.0
- Testing used the isolated local Book Corner PostgreSQL container.
- No remote Supabase environment was contacted.

## Migrations

- 20260727_002_book_corner_core.sql applied successfully.
- 20260802_003_secure_checkout_creation.sql applied successfully after two minimal corrections.

## Defects found and corrected

1. Ambiguous PL/pgSQL order-column references.
   - Corrected by aliasing public.orders and qualifying selected and filtered columns.

2. ON CONFLICT could not match the partial unique checkout_request_id index.
   - Corrected by adding:
     WHERE checkout_request_id IS NOT NULL
     to the conflict target.

## Schema verification

- books, orders, order_items and admin_users exist.
- orders.checkout_request_id exists as UUID.
- orders_checkout_request_id_idx exists.
- create_book_corner_order exists.
- All four intended public tables have RLS enabled.

## Storage and permissions

- book-covers exists and is public.
- book-files exists and is private.
- service_role and postgres can execute create_book_corner_order.
- PUBLIC, anon and authenticated do not have execution permission.

## Sequential smoke test

- One synthetic active book was used.
- The same checkout request UUID was submitted twice.
- Both calls returned the same order ID and order reference.
- Only one order and one order_item were created.
- Database price snapshot was 12345 cents.
- Quantity was 2.
- Database-calculated total and line total were 24690 cents.
- Initial statuses were PENDING and NOT_FULFILLED.
- The test transaction was rolled back.
- Follow-up queries confirmed zero synthetic books and zero synthetic orders remained.

## Limitations

- Concurrent simultaneous submission testing has not yet been completed.
- The complete invalid-input matrix has not yet been executed.
- The Next.js /api/orders route has not yet been tested end-to-end against this local database.
- No migration has been applied remotely.
