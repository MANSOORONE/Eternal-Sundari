-- New migration only. Leave migrations 001–004 unchanged.
CREATE TABLE IF NOT EXISTS public.customer_addresses (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 label TEXT NOT NULL DEFAULT 'Home' CHECK (label IN ('Home','Work','Other')),
 full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 120),
 phone TEXT NOT NULL CHECK (length(trim(phone)) BETWEEN 7 AND 30),
 address_line1 TEXT NOT NULL CHECK (length(trim(address_line1)) BETWEEN 1 AND 200),
 address_line2 TEXT CHECK (address_line2 IS NULL OR length(address_line2) <= 200),
 locality TEXT NOT NULL CHECK (length(trim(locality)) BETWEEN 1 AND 120),
 landmark TEXT CHECK (landmark IS NULL OR length(landmark) <= 120),
 city TEXT NOT NULL CHECK (length(trim(city)) BETWEEN 1 AND 100),
 state TEXT NOT NULL CHECK (length(trim(state)) BETWEEN 1 AND 100),
 postal_code TEXT NOT NULL CHECK (postal_code ~ '^[0-9]{6}$'),
 is_default BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON public.customer_addresses(customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_addresses_one_default
 ON public.customer_addresses(customer_id) WHERE is_default = TRUE;
DROP TRIGGER IF EXISTS trg_customer_addresses_updated_at ON public.customer_addresses;
CREATE TRIGGER trg_customer_addresses_updated_at BEFORE UPDATE ON public.customer_addresses
 FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_addresses FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_addresses TO service_role;
