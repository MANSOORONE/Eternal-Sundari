
BEGIN;

-- 1. Create a private, atomic customer ID counter.
CREATE TABLE public.customer_id_counter (
    counter_key TEXT PRIMARY KEY
        CHECK (counter_key = 'customer'),
    last_sequence BIGINT NOT NULL
        CHECK (last_sequence >= 0)
);

INSERT INTO public.customer_id_counter (
    counter_key,
    last_sequence
)
VALUES ('customer', 0);

ALTER TABLE public.customer_id_counter
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES
    ON TABLE public.customer_id_counter
    FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.customer_id_counter OWNER TO postgres;

-- 2. Create a trusted customer profile operation.
CREATE OR REPLACE FUNCTION public.create_customer_profile(
    p_user_id UUID,
    p_full_name TEXT DEFAULT NULL,
    p_phone TEXT DEFAULT NULL,
    p_avatar_url TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_email TEXT;
    v_existing_role TEXT;
    v_existing_customer_id TEXT;
    v_sequence BIGINT;
    v_customer_id TEXT;
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'User ID is required';
    END IF;

    -- Make repeated calls for an existing customer idempotent.
    SELECT p.role, p.customer_id
      INTO v_existing_role, v_existing_customer_id
      FROM public.profiles AS p
     WHERE p.id = p_user_id;

    IF FOUND THEN
        IF v_existing_role = 'customer'
           AND v_existing_customer_id IS NOT NULL THEN
            RETURN v_existing_customer_id;
        END IF;

        RAISE EXCEPTION
            'An incompatible profile already exists for this user';
    END IF;

    -- The email comes from Supabase Auth, not caller input.
    SELECT u.email
      INTO v_email
      FROM auth.users AS u
     WHERE u.id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Supabase Auth user was not found';
    END IF;

    IF v_email IS NULL OR pg_catalog.btrim(v_email) = '' THEN
        RAISE EXCEPTION 'The Auth user must have an email address';
    END IF;

    v_email := pg_catalog.btrim(v_email);

    -- Allocate an ID and insert the profile atomically.
    BEGIN
        UPDATE public.customer_id_counter
           SET last_sequence = last_sequence + 1
         WHERE counter_key = 'customer'
         RETURNING last_sequence INTO v_sequence;

        IF v_sequence IS NULL THEN
            RAISE EXCEPTION 'Customer ID counter is missing';
        END IF;

        v_customer_id :=
            'Cust_' || pg_catalog.lpad(
                v_sequence::TEXT,
                GREATEST(3, pg_catalog.length(v_sequence::TEXT)),
                '0'
            );

        INSERT INTO public.profiles (
            id,
            customer_id,
            admin_id,
            email,
            full_name,
            phone,
            avatar_url,
            role
        )
        VALUES (
            p_user_id,
            v_customer_id,
            NULL,
            v_email,
            p_full_name,
            p_phone,
            p_avatar_url,
            'customer'
        );

    EXCEPTION
        WHEN unique_violation THEN
            -- If a concurrent retry created this same profile,
            -- return its ID. The failed attempt's counter update
            -- is rolled back with this exception subtransaction.
            SELECT p.role, p.customer_id
              INTO v_existing_role, v_existing_customer_id
              FROM public.profiles AS p
             WHERE p.id = p_user_id;

            IF FOUND
               AND v_existing_role = 'customer'
               AND v_existing_customer_id IS NOT NULL THEN
                RETURN v_existing_customer_id;
            END IF;

            RAISE;
    END;

    RETURN v_customer_id;
END;
$function$;

ALTER FUNCTION public.create_customer_profile(
    UUID, TEXT, TEXT, TEXT
) OWNER TO postgres;

-- 3. Restrict execution to the trusted backend.
REVOKE ALL PRIVILEGES
    ON FUNCTION public.create_customer_profile(
        UUID, TEXT, TEXT, TEXT
    )
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
    ON FUNCTION public.create_customer_profile(
        UUID, TEXT, TEXT, TEXT
    )
    TO service_role;

-- 4. Prevent direct profile inserts through API roles.
-- Profile creation must use the protected function.
REVOKE INSERT
    ON TABLE public.profiles
    FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
