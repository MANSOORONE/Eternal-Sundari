-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.shipments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),shipment_number text NOT NULL UNIQUE,courier text,awb text,tracking_url text,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','packed','dispatched','in_transit','out_for_delivery','delivered','failed','returned_to_sender')),shipped_at timestamptz,delivered_at timestamptz,notes text,created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(order_id,id));
CREATE TABLE public.shipment_items(shipment_id uuid NOT NULL,order_id uuid NOT NULL,order_item_id uuid NOT NULL,quantity integer NOT NULL CHECK(quantity>0),PRIMARY KEY(shipment_id,order_item_id),FOREIGN KEY(order_id,shipment_id) REFERENCES public.shipments(order_id,id),FOREIGN KEY(order_id,order_item_id) REFERENCES public.order_items(order_id,id));
CREATE TABLE public.shipment_status_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),shipment_id uuid NOT NULL REFERENCES public.shipments(id),status text NOT NULL,actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,source text NOT NULL,note text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.serviceable_pincodes(pin text PRIMARY KEY CHECK(pin~'^[0-9]{6}$'),city text NOT NULL,state text NOT NULL CHECK(state IN ('Telangana','Andhra Pradesh')),serviceable boolean NOT NULL DEFAULT false,cod_available boolean NOT NULL DEFAULT false,shipping_override numeric(12,2) CHECK(shipping_override>=0),delivery_days_min integer CHECK(delivery_days_min>0),delivery_days_max integer CHECK(delivery_days_max>=delivery_days_min),active boolean NOT NULL DEFAULT false);
CREATE TABLE public.shipping_settings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),version integer NOT NULL UNIQUE CHECK(version>0),standard_fee numeric(12,2) NOT NULL CHECK(standard_fee>=0),free_shipping_threshold numeric(12,2) NOT NULL CHECK(free_shipping_threshold>=0),cod_fee numeric(12,2) NOT NULL CHECK(cod_fee>=0),enabled boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX phase1_shipping_enabled ON public.shipping_settings(enabled) WHERE enabled;
INSERT INTO public.shipping_settings(version,standard_fee,free_shipping_threshold,cod_fee,enabled) VALUES(1,80,1499,50,false);

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shipments FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.shipments TO service_role;

ALTER TABLE public.shipment_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shipment_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.shipment_items TO service_role;

ALTER TABLE public.shipment_status_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shipment_status_history FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.shipment_status_history TO service_role;

ALTER TABLE public.serviceable_pincodes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.serviceable_pincodes FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.serviceable_pincodes TO service_role;

ALTER TABLE public.shipping_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shipping_settings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.shipping_settings TO service_role;
COMMIT;
