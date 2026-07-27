-- BOOK CORNER — READ-ONLY POST-MIGRATION VERIFICATION
-- This query does not create, update or delete anything.

select jsonb_pretty(
  jsonb_build_object(
    'tables', jsonb_build_object(
      'books', to_regclass('public.books'),
      'orders', to_regclass('public.orders'),
      'order_items', to_regclass('public.order_items'),
      'admin_users', to_regclass('public.admin_users')
    ),
    'rls', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'table', c.relname,
          'enabled', c.relrowsecurity
        ) order by c.relname
      )
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('books', 'orders', 'order_items', 'admin_users')
    ), '[]'::jsonb),
    'policies', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'schema', schemaname,
          'table', tablename,
          'policy', policyname,
          'roles', roles,
          'command', cmd
        ) order by schemaname, tablename, policyname
      )
      from pg_policies
      where (schemaname = 'public' and tablename in ('books', 'orders', 'order_items', 'admin_users'))
         or (schemaname = 'storage' and tablename = 'objects' and policyname like '%book%')
    ), '[]'::jsonb),
    'storage_buckets', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', id,
          'public', public,
          'file_size_limit', file_size_limit,
          'allowed_mime_types', allowed_mime_types
        ) order by id
      )
      from storage.buckets
      where id in ('book-covers', 'book-files')
    ), '[]'::jsonb),
    'row_counts', jsonb_build_object(
      'books', case when to_regclass('public.books') is null then null else (select count(*) from public.books) end,
      'orders', case when to_regclass('public.orders') is null then null else (select count(*) from public.orders) end,
      'order_items', case when to_regclass('public.order_items') is null then null else (select count(*) from public.order_items) end,
      'admin_users', case when to_regclass('public.admin_users') is null then null else (select count(*) from public.admin_users) end
    )
  )
) as book_corner_core_verification;
