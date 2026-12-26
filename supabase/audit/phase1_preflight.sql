-- Eternal Sundari: Phase 1 read-only preflight (review utility, not a migration).
-- Run only on the intended project after confirming the database identity.
-- Run with a client that shows all result sets, or inspect the SELECTs individually
-- in separate read-only transactions. Stop on error or missing core relations.
-- No row-level customer/profile/address data or credentials are returned.
-- The migration history query assumes the standard Supabase CLI history table.
-- A missing history table requires manual reconciliation; do not repair history here.

BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '5s';

-- 1. Baseline and relation existence (including the expected 005 table).
SELECT current_database() AS database_name, current_setting('server_version') AS postgres_version,
       current_setting('transaction_read_only') AS read_only,
       to_regclass('supabase_migrations.schema_migrations') AS migration_history_table,
       to_regclass('public.customer_addresses') AS customer_addresses_table,
       to_regclass('public.inventory_items') AS inventory_items_table;

-- 2. Migration versions; no executed SQL statements or customer data.
SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;

-- 3. Public table/column baseline, constraints, indexes, policies and grants.
SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
FROM information_schema.columns WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r','p') ORDER BY c.relname;

SELECT c.relname AS table_name, con.conname, con.contype,
       pg_get_constraintdef(con.oid, true) AS definition
FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' ORDER BY c.relname, con.conname;

SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' ORDER BY tablename, indexname;

SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;

SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('anon','authenticated','service_role','PUBLIC')
ORDER BY table_name, grantee, privilege_type;

SELECT c.relname AS table_name, t.tgname, pg_get_triggerdef(t.oid, true) AS definition
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal ORDER BY c.relname, t.tgname;

SELECT p.proname AS function_name, pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer, p.proacl AS acl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' ORDER BY p.proname, arguments;

-- 4. Catalogue-only counts and stock reconciliation. No inferred opening stock.
SELECT 'products' AS relation, count(*) AS row_count FROM public.products
UNION ALL SELECT 'product_variants', count(*) FROM public.product_variants
UNION ALL SELECT 'product_images', count(*) FROM public.product_images
UNION ALL SELECT 'categories', count(*) FROM public.categories
UNION ALL SELECT 'profiles', count(*) FROM public.profiles;

SELECT count(*) FILTER (WHERE active) AS active_variants,
       count(*) FILTER (WHERE NOT active AND stock > 0) AS inactive_with_stock,
       coalesce(sum(stock),0) AS legacy_stock_total
FROM public.product_variants;

SELECT p.product_id, p.name, p.sku AS parent_sku, p.active,
       count(v.id) AS variant_count, coalesce(sum(v.stock),0) AS legacy_variant_stock
FROM public.products p LEFT JOIN public.product_variants v ON v.product_id = p.id
GROUP BY p.id, p.product_id, p.name, p.sku, p.active ORDER BY p.product_id;

SELECT sku AS duplicate_sku, count(*) AS variant_count
FROM public.product_variants GROUP BY sku HAVING count(*) > 1 ORDER BY sku;

SELECT p.product_id, p.sku AS parent_sku, v.variant_id, v.variant_key, v.sku AS legacy_sku,
       v.color_code, v.size, v.active, v.stock
FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
ORDER BY p.product_id, v.variant_id;

SELECT p.product_id, p.sku, p.name
FROM public.products p WHERE NOT EXISTS (
  SELECT 1 FROM public.product_variants v WHERE v.product_id = p.id
) ORDER BY p.product_id;

SELECT p.product_id, v.variant_id, v.variant_key, v.stock
FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
WHERE NOT v.active AND v.stock > 0 ORDER BY p.product_id, v.variant_id;

-- 5. Media configuration metadata (no object contents).
SELECT id, name, public FROM storage.buckets ORDER BY id;
SELECT tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'storage' ORDER BY tablename, policyname;

-- No changes, even if the SQL client is privileged.
ROLLBACK;
