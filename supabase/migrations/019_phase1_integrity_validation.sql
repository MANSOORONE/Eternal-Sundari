-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
-- One-time deployment validation immediately following 018, before opening inventory writes.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['inventory_items','inventory_movements','carts','cart_items','wishlists','wishlist_items','orders','order_items','order_status_history','order_item_adjustments','cancellation_requests','inventory_reservations','checkout_idempotency','payments','payment_events','payment_event_processing','refunds','shipments','shipment_items','shipment_status_history','serviceable_pincodes','shipping_settings','return_requests','return_request_items','return_shipments','return_inspections','exchange_items','return_status_history','coupons','coupon_redemptions','product_promotions','campaigns','campaign_products','tax_categories','tax_rates','order_tax_lines','invoices','admin_roles','admin_permissions','admin_role_permissions','admin_memberships','admin_audit_logs','support_tickets','support_ticket_messages','product_reviews','cms_pages','cms_sections','banners','collections','collection_products','notification_preferences','notification_outbox','notification_delivery_attempts','customer_consent_history','privacy_requests','guest_order_access','restock_subscriptions'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN RAISE EXCEPTION 'Missing RLS: %',t; END IF;
  IF has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,REFERENCES') OR has_any_column_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,REFERENCES') THEN RAISE EXCEPTION 'Unexpected browser grant: %',t; END IF;
 END LOOP;
 -- Explicitly check column-level privileges, not only table grants.
 FOREACH t IN ARRAY ARRAY['profiles','product_variants','customer_addresses','customer_id_counter','daily_order_counters'] LOOP
  IF has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,REFERENCES') OR has_any_column_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,REFERENCES') THEN RAISE EXCEPTION 'Unexpected legacy browser grant: %',t; END IF;
 END LOOP;
 IF has_table_privilege('service_role','public.profiles','INSERT') OR has_any_column_privilege('service_role','public.profiles','INSERT') OR has_column_privilege('service_role','public.profiles','role','UPDATE') THEN RAISE EXCEPTION 'Migration 004 profile protection regression'; END IF;
 IF has_table_privilege('service_role','public.customer_id_counter','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN RAISE EXCEPTION 'Unexpected customer counter grant'; END IF;
 IF has_column_privilege('anon','public.product_images','created_by','SELECT') OR has_column_privilege('authenticated','public.product_images','created_by','SELECT') OR has_column_privilege('anon','public.product_images','storage_path','SELECT') OR has_column_privilege('authenticated','public.product_images','storage_path','SELECT') THEN RAISE EXCEPTION 'Internal media columns exposed'; END IF;
 IF (SELECT count(*) FROM storage.buckets WHERE id IN ('product-media','return-evidence','invoice-documents') AND public=false)<>3 THEN RAISE EXCEPTION 'Private bucket configuration mismatch'; END IF;
 IF (SELECT count(*) FROM public.inventory_items)<>18 OR (SELECT sum(on_hand) FROM public.inventory_items)<>64 OR (SELECT count(*) FROM public.inventory_movements)<>18 THEN RAISE EXCEPTION 'Inventory totals mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.product_variants v LEFT JOIN public.inventory_items i ON i.variant_id=v.id WHERE i.id IS NULL OR i.product_id<>v.product_id OR i.sku<>v.sku OR i.on_hand<>v.stock OR i.reserved<>0) THEN RAISE EXCEPTION 'Variant stock mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.inventory_items i LEFT JOIN public.inventory_movements m ON m.inventory_item_id=i.id AND m.movement_type='opening_balance' GROUP BY i.id,i.on_hand HAVING count(m.id)<>1 OR sum(m.quantity_delta)<>i.on_hand OR sum(m.reserved_delta)<>0) THEN RAISE EXCEPTION 'Opening movement mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.products WHERE active<>(publication_status='published') OR legacy_sku IS NULL) THEN RAISE EXCEPTION 'Product lifecycle mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.product_variants WHERE legacy_sku IS NULL) THEN RAISE EXCEPTION 'Missing legacy SKU'; END IF;
 IF EXISTS(SELECT 1 FROM public.admin_memberships) OR EXISTS(SELECT 1 FROM public.shipping_settings WHERE enabled) OR EXISTS(SELECT 1 FROM public.tax_rates WHERE active) THEN RAISE EXCEPTION 'Unexpected launch activation'; END IF;
END $$;
COMMIT;
