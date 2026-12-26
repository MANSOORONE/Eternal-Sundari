-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.inventory_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.products(id), variant_id uuid,
 sku text NOT NULL UNIQUE, on_hand integer NOT NULL DEFAULT 0 CHECK(on_hand>=0), reserved integer NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=on_hand),
 available integer GENERATED ALWAYS AS (on_hand-reserved) STORED, low_stock_threshold integer NOT NULL DEFAULT 5 CHECK(low_stock_threshold>=0),
 allow_backorder boolean NOT NULL DEFAULT false CHECK(NOT allow_backorder), version bigint NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(product_id,variant_id) REFERENCES public.product_variants(product_id,id)
);
CREATE UNIQUE INDEX phase1_inventory_product ON public.inventory_items(product_id) WHERE variant_id IS NULL;
CREATE UNIQUE INDEX phase1_inventory_variant ON public.inventory_items(variant_id) WHERE variant_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.phase1_inventory_validate() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.variant_id IS DISTINCT FROM OLD.variant_id OR NEW.sku IS DISTINCT FROM OLD.sku THEN RAISE EXCEPTION 'Inventory identity is immutable'; END IF;
 END IF;
 PERFORM 1 FROM public.products WHERE id=NEW.product_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown product'; END IF;
 IF EXISTS (SELECT 1 FROM public.inventory_items i WHERE i.product_id=NEW.product_id AND i.id<>NEW.id AND (i.variant_id IS NULL)<>(NEW.variant_id IS NULL)) THEN RAISE EXCEPTION 'Mixed inventory levels'; END IF;
 IF NEW.variant_id IS NULL THEN
  IF EXISTS(SELECT 1 FROM public.product_variants WHERE product_id=NEW.product_id) OR NOT EXISTS(SELECT 1 FROM public.products WHERE id=NEW.product_id AND sku=NEW.sku) THEN RAISE EXCEPTION 'Invalid product inventory'; END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM public.product_variants WHERE id=NEW.variant_id AND product_id=NEW.product_id AND sku=NEW.sku) THEN RAISE EXCEPTION 'Invalid variant inventory'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_inventory_validate() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_inventory_validate() TO service_role;
CREATE TRIGGER phase1_inventory_validate BEFORE INSERT OR UPDATE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.phase1_inventory_validate();
CREATE TABLE public.inventory_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id),
 movement_type text NOT NULL CHECK(movement_type IN ('opening_balance','sale','reservation','release','return_restock','damage_writeoff','manual_adjustment','exchange','purchase')),
 quantity_delta integer NOT NULL, reserved_delta integer NOT NULL DEFAULT 0, on_hand_after integer NOT NULL CHECK(on_hand_after>=0), reserved_after integer NOT NULL CHECK(reserved_after>=0 AND reserved_after<=on_hand_after),
 reference_type text NOT NULL, reference_id uuid, reason text NOT NULL CHECK(length(trim(reason))>0), actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL, idempotency_key text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(quantity_delta<>0 OR reserved_delta<>0 OR movement_type='opening_balance')
);
CREATE INDEX phase1_movements_item ON public.inventory_movements(inventory_item_id,created_at);

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.inventory_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.inventory_items TO service_role;

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.inventory_movements FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.inventory_movements TO service_role;
COMMIT;
