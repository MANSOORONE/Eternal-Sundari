-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),provider text NOT NULL CHECK(provider IN ('razorpay','cod','manual')),method text,payment_type text NOT NULL CHECK(payment_type IN ('online','cod')),status text NOT NULL DEFAULT 'created' CHECK(status IN ('created','pending','authorized','captured','collected','failed','partially_refunded','refunded','cancelled')),amount numeric(12,2) NOT NULL CHECK(amount>=0),captured_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK(captured_amount>=0 AND captured_amount<=amount),currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'),provider_order_id text,provider_payment_id text,idempotency_key text NOT NULL UNIQUE,failure_reason text,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(order_id,id),UNIQUE(provider,provider_order_id),UNIQUE(provider,provider_payment_id),CHECK(status<>'collected' OR payment_type='cod'),CHECK(status<>'captured' OR payment_type='online'),CHECK(provider<>'cod' OR payment_type='cod'),CHECK(provider<>'razorpay' OR payment_type='online'));
CREATE TABLE public.payment_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),payment_id uuid REFERENCES public.payments(id),provider text NOT NULL,provider_event_id text NOT NULL,event_type text NOT NULL,signature_verified boolean NOT NULL,payload jsonb NOT NULL DEFAULT '{}',received_at timestamptz NOT NULL DEFAULT now(),UNIQUE(provider,provider_event_id));
CREATE TABLE public.payment_event_processing(event_id uuid PRIMARY KEY REFERENCES public.payment_events(id),status text NOT NULL CHECK(status IN ('pending','processed','failed','ignored')),error_code text,processed_at timestamptz);
CREATE TABLE public.refunds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),payment_id uuid NOT NULL,return_item_id uuid,amount numeric(12,2) NOT NULL CHECK(amount>0),method text NOT NULL CHECK(method IN ('razorpay_original','bank_transfer','upi_manual')),status text NOT NULL DEFAULT 'pending_approval' CHECK(status IN ('pending_approval','approved','initiated','processing','succeeded','failed','cancelled')),reason text NOT NULL,provider_refund_id text UNIQUE,manual_transfer_reference text,approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,processed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,idempotency_key text NOT NULL UNIQUE,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(order_id,payment_id) REFERENCES public.payments(order_id,id),CHECK(status<>'succeeded' OR (CASE WHEN method='razorpay_original' THEN provider_refund_id IS NOT NULL ELSE manual_transfer_reference IS NOT NULL END)));
CREATE FUNCTION public.phase1_refund_ceiling() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE ceiling numeric; allocated numeric; kind text;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.payment_id IS DISTINCT FROM OLD.payment_id OR NEW.order_id IS DISTINCT FROM OLD.order_id THEN RAISE EXCEPTION 'Refund payment identity is immutable'; END IF;
  IF OLD.status='succeeded' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.method IS DISTINCT FROM OLD.method) THEN RAISE EXCEPTION 'Successful refund is immutable'; END IF;
 END IF;
 SELECT captured_amount,payment_type INTO ceiling,kind FROM public.payments WHERE id=NEW.payment_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing payment'; END IF;
 IF (kind='online')<>(NEW.method='razorpay_original') THEN RAISE EXCEPTION 'Invalid refund method'; END IF;
 IF NEW.status IN ('approved','initiated','processing','succeeded') THEN
 SELECT coalesce(sum(amount),0) INTO allocated FROM public.refunds WHERE payment_id=NEW.payment_id AND id<>NEW.id AND status IN ('approved','initiated','processing','succeeded');
 IF allocated+NEW.amount>ceiling THEN RAISE EXCEPTION 'Refund exceeds captured balance'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_refund_ceiling() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_refund_ceiling() TO service_role;
CREATE TRIGGER phase1_refund_ceiling BEFORE INSERT OR UPDATE ON public.refunds FOR EACH ROW EXECUTE FUNCTION public.phase1_refund_ceiling();

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payments FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payments TO service_role;

ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payment_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.payment_events TO service_role;

ALTER TABLE public.payment_event_processing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payment_event_processing FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payment_event_processing TO service_role;

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.refunds FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.refunds TO service_role;
-- Prevent a backwards capture adjustment from invalidating allocated refunds.
CREATE FUNCTION public.phase1_payment_refund_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE allocated numeric;
BEGIN
 IF NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.payment_type IS DISTINCT FROM OLD.payment_type THEN RAISE EXCEPTION 'Payment identity is immutable'; END IF;
 SELECT coalesce(sum(amount),0) INTO allocated FROM public.refunds WHERE payment_id=OLD.id AND status IN ('approved','initiated','processing','succeeded');
 IF NEW.captured_amount<allocated THEN RAISE EXCEPTION 'Captured amount below allocated refunds'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_payment_refund_guard() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_payment_refund_guard() TO service_role;
CREATE TRIGGER phase1_payment_refund_guard BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.phase1_payment_refund_guard();
COMMIT;
