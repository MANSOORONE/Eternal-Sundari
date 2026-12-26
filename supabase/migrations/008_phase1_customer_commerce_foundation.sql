-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
DO $$ BEGIN IF to_regclass('public.customer_addresses') IS NULL THEN RAISE EXCEPTION 'Review and apply migration 005 first'; END IF; END $$;
ALTER TABLE public.profiles ADD COLUMN phone_verified_at timestamptz, ADD COLUMN email_verified_at timestamptz, ADD COLUMN account_status text NOT NULL DEFAULT 'active' CHECK(account_status IN ('active','suspended','deletion_requested'));
CREATE TABLE public.carts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE, guest_token_hash text UNIQUE,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','converted','abandoned','merged')), currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'), expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), CHECK((customer_id IS NULL)<>(guest_token_hash IS NULL))
);
CREATE UNIQUE INDEX phase1_active_customer_cart ON public.carts(customer_id) WHERE status='active' AND customer_id IS NOT NULL;
CREATE TABLE public.cart_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id), variant_id uuid, quantity integer NOT NULL CHECK(quantity>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(product_id,variant_id) REFERENCES public.product_variants(product_id,id), UNIQUE NULLS NOT DISTINCT(cart_id,product_id,variant_id)
);
CREATE TABLE public.wishlists (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE, guest_token_hash text UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), CHECK((customer_id IS NULL)<>(guest_token_hash IS NULL))
);
CREATE TABLE public.wishlist_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), wishlist_id uuid NOT NULL REFERENCES public.wishlists(id) ON DELETE CASCADE, product_id uuid NOT NULL REFERENCES public.products(id), variant_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(product_id,variant_id) REFERENCES public.product_variants(product_id,id), UNIQUE NULLS NOT DISTINCT(wishlist_id,product_id,variant_id)
);
CREATE FUNCTION public.phase1_set_default_address(p_customer uuid,p_address uuid) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=p_customer FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.customer_addresses WHERE id=p_address AND customer_id=p_customer) THEN RAISE EXCEPTION 'Address not found'; END IF;
 UPDATE public.customer_addresses SET is_default=false WHERE customer_id=p_customer AND is_default AND id<>p_address;
 UPDATE public.customer_addresses SET is_default=true WHERE id=p_address AND customer_id=p_customer;
END $$;
REVOKE ALL ON FUNCTION public.phase1_set_default_address(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_set_default_address(uuid,uuid) TO service_role;

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.carts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.carts TO service_role;

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cart_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cart_items TO service_role;

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wishlists FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wishlists TO service_role;

ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wishlist_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.wishlist_items TO service_role;
-- A new phone/email value must not inherit the previous verification timestamp.
CREATE FUNCTION public.phase1_reset_contact_verification() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.phone IS DISTINCT FROM OLD.phone THEN NEW.phone_verified_at:=NULL; END IF;
 IF NEW.email IS DISTINCT FROM OLD.email THEN NEW.email_verified_at:=NULL; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_reset_contact_verification() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_reset_contact_verification() TO service_role;
CREATE TRIGGER phase1_reset_contact_verification BEFORE UPDATE OF phone,email ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.phase1_reset_contact_verification();
COMMIT;
