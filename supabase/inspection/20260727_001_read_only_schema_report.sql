-- BOOK CORNER — READ-ONLY SUPABASE SCHEMA REPORT
-- This query does not create, update or delete anything.

select jsonb_pretty(
  jsonb_build_object(
    'generated_at', now(),
    'target_tables', jsonb_build_object(
      'books', to_regclass('public.books'),
      'orders', to_regclass('public.orders'),
      'order_items', to_regclass('public.order_items'),
      'admin_users', to_regclass('public.admin_users')
    ),
    'columns', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'table', c.table_name,
            'column', c.column_name,
            'position', c.ordinal_position,
            'type', c.data_type,
            'udt', c.udt_name,
            'nullable', c.is_nullable,
            'default', c.column_default
          )
          order by c.table_name, c.ordinal_position
        )
        from information_schema.columns c
        where c.table_schema = 'public'
          and c.table_name in ('books', 'orders', 'order_items', 'admin_users')
      ),
      '[]'::jsonb
    ),
    'constraints', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'table', tc.table_name,
            'name', tc.constraint_name,
            'type', tc.constraint_type
          )
          order by tc.table_name, tc.constraint_name
        )
        from information_schema.table_constraints tc
        where tc.table_schema = 'public'
          and tc.table_name in ('books', 'orders', 'order_items', 'admin_users')
      ),
      '[]'::jsonb
    ),
    'row_level_security', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'table', cls.relname,
            'rls_enabled', cls.relrowsecurity,
            'rls_forced', cls.relforcerowsecurity
          )
          order by cls.relname
        )
        from pg_class cls
        join pg_namespace ns on ns.oid = cls.relnamespace
        where ns.nspname = 'public'
          and cls.relname in ('books', 'orders', 'order_items', 'admin_users')
          and cls.relkind = 'r'
      ),
      '[]'::jsonb
    ),
    'policies', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'schema', p.schemaname,
            'table', p.tablename,
            'name', p.policyname,
            'command', p.cmd,
            'roles', p.roles,
            'using', p.qual,
            'check', p.with_check
          )
          order by p.schemaname, p.tablename, p.policyname
        )
        from pg_policies p
        where (p.schemaname = 'public'
          and p.tablename in ('books', 'orders', 'order_items', 'admin_users'))
          or (p.schemaname = 'storage' and p.tablename = 'objects')
      ),
      '[]'::jsonb
    ),
    'storage_buckets', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', b.id,
            'name', b.name,
            'public', b.public,
            'file_size_limit', b.file_size_limit,
            'allowed_mime_types', b.allowed_mime_types
          )
          order by b.id
        )
        from storage.buckets b
      ),
      '[]'::jsonb
    )
  )
) as book_corner_schema_report;
