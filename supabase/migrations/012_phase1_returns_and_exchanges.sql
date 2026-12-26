-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.return_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_number text NOT NULL UNIQUE,order_id uuid NOT NULL REFERENCES public.orders(id),customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,request_type text NOT NULL CHECK(request_type IN ('return','exchange')),status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','under_review','approved','rejected','pickup_scheduled','picked_up','in_transit','received','inspection','partially_approved','refund_pending','exchange_pending','resolved','closed','cancelled')),reason_code text NOT NULL,reason_text text,reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,reviewed_at timestamptz,decision_reason text,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(order_id,id));
CREATE TABLE public.return_request_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL,order_id uuid NOT NULL,order_item_id uuid NOT NULL,quantity integer NOT NULL CHECK(quantity>0),resolution text NOT NULL CHECK(resolution IN ('refund','exchange','replacement','other')),status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','under_review','approved','rejected','pickup','received','inspection','refund_pending','exchange_pending','resolved','closed','cancelled')),reported_condition text,evidence_paths text[] NOT NULL DEFAULT '{}',exception_reason text,exception_approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,return_shipping_deduction numeric(12,2) NOT NULL DEFAULT 0 CHECK(return_shipping_deduction IN (0,100)),created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(order_id,request_id) REFERENCES public.return_requests(order_id,id),FOREIGN KEY(order_id,order_item_id) REFERENCES public.order_items(order_id,id),UNIQUE(order_id,id));
CREATE UNIQUE INDEX phase1_active_return_item ON public.return_request_items(order_item_id) WHERE status NOT IN ('rejected','resolved','closed','cancelled');
ALTER TABLE public.refunds ADD FOREIGN KEY(order_id,return_item_id) REFERENCES public.return_request_items(order_id,id);
CREATE FUNCTION public.phase1_return_validate() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item public.order_items%ROWTYPE; used_qty bigint; cancelled_qty bigint; request_time timestamptz; reason text;
BEGIN
 SELECT * INTO item FROM public.order_items WHERE id=NEW.order_item_id FOR UPDATE;
 SELECT created_at,reason_code INTO request_time,reason FROM public.return_requests WHERE id=NEW.request_id AND order_id=NEW.order_id;
 IF NOT FOUND OR item.delivered_at IS NULL OR request_time >= ((date_trunc('day',item.delivered_at AT TIME ZONE 'Asia/Kolkata')+(item.return_window_days_snapshot+1)*interval '1 day') AT TIME ZONE 'Asia/Kolkata') THEN RAISE EXCEPTION 'Outside return window'; END IF;
 IF item.return_policy_snapshot='non_returnable' AND (reason NOT IN ('damaged','defective','wrong_item') OR (NEW.status NOT IN ('submitted','under_review','rejected','cancelled') AND (NEW.exception_approved_by IS NULL OR NEW.exception_reason IS NULL))) THEN RAISE EXCEPTION 'Non-returnable policy'; END IF;
 IF reason IN ('damaged','defective','wrong_item') AND NEW.return_shipping_deduction<>0 THEN RAISE EXCEPTION 'Brand covers return shipping'; END IF;
 IF NEW.status NOT IN ('rejected','cancelled') THEN
 SELECT coalesce(sum(quantity),0) INTO used_qty FROM public.return_request_items WHERE order_item_id=NEW.order_item_id AND id<>NEW.id AND status NOT IN ('rejected','cancelled');
 SELECT coalesce(sum(quantity),0) INTO cancelled_qty FROM public.cancellation_requests WHERE order_item_id=NEW.order_item_id AND status IN ('approved','completed');
 IF used_qty+cancelled_qty+NEW.quantity>item.quantity THEN RAISE EXCEPTION 'Return exceeds eligible quantity'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_return_validate() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_return_validate() TO service_role;
CREATE TRIGGER phase1_return_validate BEFORE INSERT OR UPDATE ON public.return_request_items FOR EACH ROW EXECUTE FUNCTION public.phase1_return_validate();
CREATE TABLE public.return_shipments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL REFERENCES public.return_requests(id),pickup_method text NOT NULL CHECK(pickup_method IN ('courier_pickup','customer_self_ship')),courier text,awb text,tracking_url text,pickup_address jsonb,status text NOT NULL CHECK(status IN ('scheduled','picked_up','in_transit','received','failed','rescheduled','cancelled')),scheduled_at timestamptz,picked_up_at timestamptz,received_at timestamptz,failure_reason text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.return_inspections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),return_item_id uuid NOT NULL REFERENCES public.return_request_items(id),inspector_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,result text NOT NULL CHECK(result IN ('passed','failed')),condition text,notes text,evidence_paths text[] NOT NULL DEFAULT '{}',rejection_reason text,inspected_at timestamptz NOT NULL DEFAULT now(),CHECK(result<>'failed' OR rejection_reason IS NOT NULL));
CREATE TABLE public.exchange_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),return_item_id uuid NOT NULL UNIQUE REFERENCES public.return_request_items(id),replacement_product_id uuid NOT NULL REFERENCES public.products(id),replacement_variant_id uuid,replacement_sku text NOT NULL,replacement_name text NOT NULL,replacement_value numeric(12,2) NOT NULL CHECK(replacement_value>=0),original_value numeric(12,2) NOT NULL CHECK(original_value>=0),price_difference numeric(12,2) GENERATED ALWAYS AS (replacement_value-original_value) STORED,difference_payment_status text NOT NULL DEFAULT 'pending' CHECK(difference_payment_status IN ('pending','not_required','paid','refund_pending','refunded')),replacement_order_id uuid REFERENCES public.orders(id),status text NOT NULL DEFAULT 'pending_stock_check' CHECK(status IN ('pending_stock_check','awaiting_difference_payment','approved','ready_to_dispatch','dispatched','completed','cancelled')),created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(replacement_product_id,replacement_variant_id) REFERENCES public.product_variants(product_id,id));
CREATE TABLE public.return_status_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),request_id uuid NOT NULL REFERENCES public.return_requests(id),return_item_id uuid REFERENCES public.return_request_items(id),old_status text,new_status text NOT NULL,actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,source text NOT NULL,note text,created_at timestamptz NOT NULL DEFAULT now());

ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.return_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.return_requests TO service_role;

ALTER TABLE public.return_request_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.return_request_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.return_request_items TO service_role;

ALTER TABLE public.return_shipments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.return_shipments FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.return_shipments TO service_role;

ALTER TABLE public.return_inspections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.return_inspections FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.return_inspections TO service_role;

ALTER TABLE public.exchange_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.exchange_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.exchange_items TO service_role;

ALTER TABLE public.return_status_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.return_status_history FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.return_status_history TO service_role;
COMMIT;
