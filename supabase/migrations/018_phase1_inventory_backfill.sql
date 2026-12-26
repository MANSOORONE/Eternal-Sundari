-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
-- Exact approved mapping. Any drift aborts the entire migration; do not edit quantities to force a pass.
LOCK TABLE public.products, public.product_variants, public.inventory_items, public.inventory_movements IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE phase1_sku_mapping(old_parent text NOT NULL,new_parent text NOT NULL,old_variant_key text PRIMARY KEY,new_variant_sku text NOT NULL UNIQUE,qty integer NOT NULL,parent_active boolean NOT NULL) ON COMMIT DROP;
INSERT INTO phase1_sku_mapping VALUES
('ES-SAR-001','ES-SAR-0001','ES-SAR-001-RED-FS','ES-SAR-0001-RED-FS',6,true),
('ES-SAR-001','ES-SAR-0001','ES-SAR-001-GRN-FS','ES-SAR-0001-GRN-FS',4,true),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-ROSE-XS','ES-KRT-0002-ROSE-XS',2,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-ROSE-S','ES-KRT-0002-ROSE-S',5,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-ROSE-M','ES-KRT-0002-ROSE-M',7,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-ROSE-L','ES-KRT-0002-ROSE-L',4,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-ROSE-XL','ES-KRT-0002-ROSE-XL',2,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-IVR-XS','ES-KRT-0002-IVR-XS',3,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-IVR-S','ES-KRT-0002-IVR-S',4,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-IVR-M','ES-KRT-0002-IVR-M',6,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-IVR-L','ES-KRT-0002-IVR-L',3,false),
('ES-KRT-002','ES-KRT-0002','ES-KRT-002-IVR-XL','ES-KRT-0002-IVR-XL',1,false),
('ES-WST-003','ES-WST-0003','ES-WST-003-BLK-S','ES-WST-0003-BLK-S',3,false),
('ES-WST-003','ES-WST-0003','ES-WST-003-BLK-M','ES-WST-0003-BLK-M',5,false),
('ES-WST-003','ES-WST-0003','ES-WST-003-BLK-L','ES-WST-0003-BLK-L',2,false),
('ES-WST-003','ES-WST-0003','ES-WST-003-GLD-S','ES-WST-0003-GLD-S',2,false),
('ES-WST-003','ES-WST-0003','ES-WST-003-GLD-M','ES-WST-0003-GLD-M',4,false),
('ES-WST-003','ES-WST-0003','ES-WST-003-GLD-L','ES-WST-0003-GLD-L',1,false);
DO $$
BEGIN
 IF (SELECT count(*) FROM public.products)<>3 OR (SELECT count(*) FROM public.product_variants)<>18 OR (SELECT sum(stock) FROM public.product_variants)<>64 THEN RAISE EXCEPTION 'Catalogue or stock drift: refresh audit and approval'; END IF;
 IF EXISTS(SELECT 1 FROM phase1_sku_mapping m LEFT JOIN public.products p ON p.sku=m.old_parent LEFT JOIN public.product_variants v ON v.product_id=p.id AND v.variant_key=m.old_variant_key WHERE p.id IS NULL OR v.id IS NULL OR p.active<>m.parent_active OR NOT v.active OR v.stock<>m.qty OR v.sku<>m.old_parent OR p.legacy_sku IS NOT NULL OR v.legacy_sku IS NOT NULL) THEN RAISE EXCEPTION 'Approved mapping mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.inventory_items) OR EXISTS(SELECT 1 FROM public.inventory_movements) THEN RAISE EXCEPTION 'Inventory already populated'; END IF;
END $$;
UPDATE public.products p SET legacy_sku=p.sku,sku=m.new_parent FROM (SELECT DISTINCT old_parent,new_parent FROM phase1_sku_mapping) m WHERE p.sku=m.old_parent;
UPDATE public.product_variants v SET legacy_sku=v.sku,sku=m.new_variant_sku FROM phase1_sku_mapping m WHERE v.variant_key=m.old_variant_key;
ALTER TABLE public.products ADD CONSTRAINT phase1_product_sku_format CHECK(sku~'^ES-[A-Z0-9]+-[0-9]{4}$');
ALTER TABLE public.product_variants ADD CONSTRAINT phase1_variant_sku_unique UNIQUE(sku), ADD CONSTRAINT phase1_variant_sku_format CHECK(sku~'^ES-[A-Z0-9]+-[0-9]{4}-[A-Z0-9]+-[A-Z0-9]+$');
INSERT INTO public.inventory_items(product_id,variant_id,sku,on_hand,reserved)
 SELECT v.product_id,v.id,v.sku,v.stock,0 FROM public.product_variants v JOIN phase1_sku_mapping m ON m.old_variant_key=v.variant_key;
INSERT INTO public.inventory_movements(inventory_item_id,movement_type,quantity_delta,reserved_delta,on_hand_after,reserved_after,reference_type,reference_id,reason,idempotency_key)
 SELECT i.id,'opening_balance',i.on_hand,0,i.on_hand,0,'phase1_migration',i.variant_id,'Approved legacy stock opening balance','phase1-opening:'||i.id::text FROM public.inventory_items i;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.inventory_items)<>18 OR (SELECT sum(on_hand) FROM public.inventory_items)<>64 OR (SELECT count(*) FROM public.inventory_movements)<>18 OR EXISTS(SELECT 1 FROM public.inventory_items WHERE reserved<>0) THEN RAISE EXCEPTION 'Opening reconciliation failed'; END IF;
END $$;
-- Preserve legacy key and stock for compatibility reads; block old stock writes after migration.
CREATE FUNCTION public.phase1_legacy_stock_readonly() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.products WHERE id=NEW.product_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.inventory_items WHERE product_id=NEW.product_id AND variant_id IS NULL) THEN
  RAISE EXCEPTION 'Product-level inventory exists; explicitly migrate inventory before adding variants';
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.stock<>0 THEN RAISE EXCEPTION 'New variant must start with zero legacy stock'; END IF;
 ELSE
  IF NEW.stock IS DISTINCT FROM OLD.stock THEN RAISE EXCEPTION 'Legacy stock is read-only: use inventory workflow'; END IF;
  IF NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.sku IS DISTINCT FROM OLD.sku OR NEW.variant_key IS DISTINCT FROM OLD.variant_key OR NEW.legacy_sku IS DISTINCT FROM OLD.legacy_sku THEN RAISE EXCEPTION 'Legacy variant identity is immutable'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_legacy_stock_readonly() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_legacy_stock_readonly() TO service_role;
CREATE TRIGGER phase1_legacy_stock_readonly BEFORE INSERT OR UPDATE OF stock,sku,product_id,variant_key,legacy_sku ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.phase1_legacy_stock_readonly();
-- A parent SKU is stable once issued; an explicit reviewed migration is required to change it.
CREATE FUNCTION public.phase1_product_sku_readonly() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.sku IS DISTINCT FROM OLD.sku OR NEW.legacy_sku IS DISTINCT FROM OLD.legacy_sku THEN RAISE EXCEPTION 'Product SKU identity is immutable'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_product_sku_readonly() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_product_sku_readonly() TO service_role;
CREATE TRIGGER phase1_product_sku_readonly BEFORE UPDATE OF sku,legacy_sku ON public.products FOR EACH ROW EXECUTE FUNCTION public.phase1_product_sku_readonly();
COMMIT;
