-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_number text NOT NULL UNIQUE, customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL, customer_type text NOT NULL CHECK(customer_type IN ('registered','guest')),
 contact_name text NOT NULL, contact_phone text NOT NULL, contact_email text, phone_verified_at timestamptz, payment_method text NOT NULL CHECK(payment_method IN ('online','cod')),
 order_status text NOT NULL DEFAULT 'pending_payment' CHECK(order_status IN ('pending_payment','pending_cod_verification','confirmed','processing','packed','dispatched','out_for_delivery','delivered','cancel_requested','cancelled','partially_returned','returned','completed','payment_failed')),
 payment_status text NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','pending','authorized','partially_paid','paid','partially_refunded','refunded','failed')),
 fulfilment_status text NOT NULL DEFAULT 'unfulfilled' CHECK(fulfilment_status IN ('unfulfilled','partial','fulfilled','returned')),
 currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'), subtotal numeric(12,2) NOT NULL CHECK(subtotal>=0), discount numeric(12,2) NOT NULL DEFAULT 0 CHECK(discount>=0 AND discount<=subtotal),
 shipping numeric(12,2) NOT NULL DEFAULT 0 CHECK(shipping>=0), cod_fee numeric(12,2) NOT NULL DEFAULT 0 CHECK(cod_fee>=0), tax numeric(12,2) NOT NULL DEFAULT 0 CHECK(tax>=0), grand_total numeric(12,2) NOT NULL CHECK(grand_total=subtotal-discount+shipping+cod_fee AND tax<=grand_total),
 coupon_code_snapshot text, shipping_address jsonb NOT NULL CHECK(jsonb_typeof(shipping_address)='object'), billing_address jsonb, shipping_method_snapshot jsonb NOT NULL DEFAULT '{}', customer_note text,
 placed_at timestamptz NOT NULL DEFAULT now(), confirmed_at timestamptz, dispatched_at timestamptz, delivered_at timestamptz, cancelled_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(payment_method<>'cod' OR order_status IN ('pending_cod_verification','cancelled','payment_failed') OR phone_verified_at IS NOT NULL), CHECK(payment_method='cod' OR cod_fee=0), CHECK(length(trim(contact_name))>0 AND length(trim(contact_phone))>0)
);
CREATE INDEX phase1_orders_customer ON public.orders(customer_id,placed_at);
CREATE TABLE public.order_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.orders(id), product_id uuid REFERENCES public.products(id), variant_id uuid, product_name text NOT NULL, sku_snapshot text NOT NULL, variant_snapshot jsonb, image_snapshot text,
 quantity integer NOT NULL CHECK(quantity>0), unit_price numeric(12,2) NOT NULL CHECK(unit_price>=0), discount numeric(12,2) NOT NULL DEFAULT 0 CHECK(discount>=0), taxable_amount numeric(12,2) NOT NULL CHECK(taxable_amount>=0), tax_rate numeric(7,4) NOT NULL CHECK(tax_rate>=0), tax_amount numeric(12,2) NOT NULL CHECK(tax_amount>=0),
 line_total numeric(12,2) NOT NULL CHECK(line_total=quantity*unit_price-discount AND line_total=taxable_amount+tax_amount), return_policy_snapshot text NOT NULL CHECK(return_policy_snapshot IN ('returnable','non_returnable')), return_policy_reason text, return_window_days_snapshot integer NOT NULL DEFAULT 7 CHECK(return_window_days_snapshot>=0),
 delivered_at timestamptz, return_deadline_exclusive timestamptz, FOREIGN KEY(product_id,variant_id) REFERENCES public.product_variants(product_id,id), UNIQUE(order_id,id), CHECK(variant_id IS NULL OR product_id IS NOT NULL), CHECK((delivered_at IS NULL)=(return_deadline_exclusive IS NULL)), CHECK(return_deadline_exclusive IS NULL OR return_deadline_exclusive=((date_trunc('day',delivered_at AT TIME ZONE 'Asia/Kolkata')+(return_window_days_snapshot+1)*interval '1 day') AT TIME ZONE 'Asia/Kolkata'))
);
CREATE TABLE public.order_status_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),old_status text,new_status text NOT NULL,source text NOT NULL CHECK(source IN ('system','customer','admin','webhook')),actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,note text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.order_item_adjustments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),order_item_id uuid,adjustment_type text NOT NULL CHECK(adjustment_type IN ('discount','tax','shipping','exchange','cancellation','other')),amount numeric(12,2) NOT NULL,reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(order_id,order_item_id) REFERENCES public.order_items(order_id,id));
CREATE TABLE public.cancellation_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),order_item_id uuid NOT NULL,quantity integer NOT NULL CHECK(quantity>0),status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','approved','rejected','cancelled','completed')),reason text NOT NULL,reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(order_id,order_item_id) REFERENCES public.order_items(order_id,id));
CREATE TABLE public.inventory_reservations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id),order_item_id uuid NOT NULL REFERENCES public.order_items(id),quantity integer NOT NULL CHECK(quantity>0),status text NOT NULL DEFAULT 'held' CHECK(status IN ('held','consumed','released','expired')),created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT (now()+interval '15 minutes'),UNIQUE(order_item_id,inventory_item_id),CHECK(expires_at>created_at));
CREATE INDEX phase1_reservations_expiry ON public.inventory_reservations(expires_at) WHERE status='held';
CREATE TABLE public.checkout_idempotency(idempotency_key text PRIMARY KEY,owner_hash text NOT NULL,request_hash text NOT NULL,order_id uuid UNIQUE REFERENCES public.orders(id),created_at timestamptz NOT NULL DEFAULT now());

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.orders FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.orders TO service_role;

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.order_items TO service_role;

ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_status_history FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.order_status_history TO service_role;

ALTER TABLE public.order_item_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_item_adjustments FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.order_item_adjustments TO service_role;

ALTER TABLE public.cancellation_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cancellation_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cancellation_requests TO service_role;

ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.inventory_reservations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.inventory_reservations TO service_role;

ALTER TABLE public.checkout_idempotency ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.checkout_idempotency FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.checkout_idempotency TO service_role;
-- Prevent a reservation from pointing to a different sellable item.
CREATE FUNCTION public.phase1_reservation_identity() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE item public.order_items%ROWTYPE; stock public.inventory_items%ROWTYPE;
BEGIN
 SELECT * INTO item FROM public.order_items WHERE id=NEW.order_item_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing order item'; END IF;
 SELECT * INTO stock FROM public.inventory_items WHERE id=NEW.inventory_item_id;
 IF NOT FOUND OR stock.product_id IS DISTINCT FROM item.product_id OR stock.variant_id IS DISTINCT FROM item.variant_id OR NEW.quantity>item.quantity THEN
  RAISE EXCEPTION 'Reservation does not match order item';
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.inventory_item_id IS DISTINCT FROM OLD.inventory_item_id OR NEW.order_item_id IS DISTINCT FROM OLD.order_item_id THEN RAISE EXCEPTION 'Reservation identity is immutable'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_reservation_identity() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_reservation_identity() TO service_role;
CREATE TRIGGER phase1_reservation_identity BEFORE INSERT OR UPDATE ON public.inventory_reservations FOR EACH ROW EXECUTE FUNCTION public.phase1_reservation_identity();
COMMIT;
