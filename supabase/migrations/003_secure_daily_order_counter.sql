
BEGIN;

-- 1. Enable row-level security on the internal order counter.
ALTER TABLE public.daily_order_counters
ENABLE ROW LEVEL SECURITY;

-- 2. Remove all table privileges granted through PUBLIC.
REVOKE ALL PRIVILEGES
ON TABLE public.daily_order_counters
FROM PUBLIC;

-- 3. Remove direct access for anonymous and signed-in customers.
REVOKE ALL PRIVILEGES
ON TABLE public.daily_order_counters
FROM anon, authenticated;

-- 4. Reset the service role's direct privileges.
REVOKE ALL PRIVILEGES
ON TABLE public.daily_order_counters
FROM service_role;

-- 5. Grant only the permissions required by the counter function.
GRANT SELECT, INSERT, UPDATE
ON TABLE public.daily_order_counters
TO service_role;

-- 6. Remove public access to the order ID generator.
REVOKE ALL PRIVILEGES
ON FUNCTION public.generate_daily_order_id(date)
FROM PUBLIC;

-- 7. Remove execution permission from customer-facing roles.
REVOKE ALL PRIVILEGES
ON FUNCTION public.generate_daily_order_id(date)
FROM anon, authenticated;

-- 8. Grant execution only to the trusted backend service role.
GRANT EXECUTE
ON FUNCTION public.generate_daily_order_id(date)
TO service_role;

-- 9. Harden the function's search path.
-- The function already schema-qualifies its counter table reference.
ALTER FUNCTION public.generate_daily_order_id(date)
SET search_path = '';

COMMIT;
