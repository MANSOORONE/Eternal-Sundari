-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
-- Browser access is backend-mediated. Keep public catalogue SELECT only under RLS.
REVOKE ALL ON TABLE public.categories FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.products FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_variants FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.product_variants TO service_role;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_images FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_images TO service_role;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated, service_role;
-- Migration 004 forbids direct profile INSERT, including service_role.
GRANT SELECT ON TABLE public.profiles TO service_role;
GRANT UPDATE (full_name,phone,avatar_url,phone_verified_at,email_verified_at,account_status,updated_at) ON TABLE public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_addresses FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_addresses TO service_role;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_id_counter FROM PUBLIC, anon, authenticated, service_role;
-- Keep migration 004 customer counter private; its SECURITY DEFINER RPC owns access.
ALTER TABLE public.customer_id_counter ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.daily_order_counters FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.daily_order_counters TO service_role;
ALTER TABLE public.daily_order_counters ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.categories TO anon, authenticated;
CREATE POLICY phase1_public_categories ON public.categories AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (active AND archived_at IS NULL);
GRANT SELECT ON public.products TO anon, authenticated;
CREATE POLICY phase1_public_products ON public.products AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (active AND publication_status='published'
 AND EXISTS (SELECT 1 FROM public.categories c WHERE c.id=products.category_id AND c.active AND c.archived_at IS NULL)
 AND (subcategory_id IS NULL OR EXISTS (SELECT 1 FROM public.categories c WHERE c.id=products.subcategory_id AND c.active AND c.archived_at IS NULL)));
-- Do not expose private object paths or creator profile IDs through direct reads.
GRANT SELECT (id,image_id,product_id,url,alt_text,is_thumbnail,sort_order,created_at,media_type,is_primary) ON public.product_images TO anon, authenticated;
CREATE POLICY phase1_public_product_images ON public.product_images AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id=product_images.product_id AND p.active AND p.publication_status='published'));

-- Storage API writes and evidence access must go through authorized backend.
INSERT INTO storage.buckets(id,name,public) VALUES ('product-media','product-media',false),('return-evidence','return-evidence',false),('invoice-documents','invoice-documents',false);
CREATE POLICY phase1_private_bucket_boundary ON storage.objects AS RESTRICTIVE FOR ALL TO anon, authenticated
 USING (bucket_id NOT IN ('product-media','return-evidence','invoice-documents'))
 WITH CHECK (bucket_id NOT IN ('product-media','return-evidence','invoice-documents'));
-- Preserve restrictions from migrations 003 and 004 explicitly.
REVOKE ALL ON FUNCTION public.generate_daily_order_id(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_daily_order_id(date) TO service_role;
REVOKE ALL ON FUNCTION public.create_customer_profile(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_profile(uuid,text,text,text) TO service_role;
ALTER FUNCTION public.is_admin() SET search_path='';
ALTER FUNCTION public.prevent_profile_role_escalation() SET search_path='';
ALTER FUNCTION public.handle_updated_at() SET search_path='';
ALTER FUNCTION public.validate_product_category_hierarchy() SET search_path='';
-- Do not revoke is_admin execution blindly: existing public catalogue RLS uses it.

-- Foreign-key lookup indexes on new tables, excluding already-covered leading keys.
CREATE INDEX p1_fk_admin_audit_logs_actor_id ON public.admin_audit_logs(actor_id);
CREATE INDEX p1_fk_admin_memberships_created_by ON public.admin_memberships(created_by);
CREATE INDEX p1_fk_admin_memberships_role_id ON public.admin_memberships(role_id);
CREATE INDEX p1_fk_admin_role_permissions_permission_key ON public.admin_role_permissions(permission_key);
CREATE INDEX p1_fk_campaign_products_product_id ON public.campaign_products(product_id);
CREATE INDEX p1_fk_cancellation_requests_order_id_order_item_id ON public.cancellation_requests(order_id,order_item_id);
CREATE INDEX p1_fk_cancellation_requests_reviewed_by ON public.cancellation_requests(reviewed_by);
CREATE INDEX p1_fk_cart_items_product_id_variant_id ON public.cart_items(product_id,variant_id);
CREATE INDEX p1_fk_carts_customer_id ON public.carts(customer_id);
CREATE INDEX p1_fk_cms_sections_page_id ON public.cms_sections(page_id);
CREATE INDEX p1_fk_collection_products_product_id ON public.collection_products(product_id);
CREATE INDEX p1_fk_coupon_redemptions_coupon_id ON public.coupon_redemptions(coupon_id);
CREATE INDEX p1_fk_coupon_redemptions_customer_id ON public.coupon_redemptions(customer_id);
CREATE INDEX p1_fk_customer_consent_history_customer_id ON public.customer_consent_history(customer_id);
CREATE INDEX p1_fk_exchange_items_replacement_product_id_replace_fbb64b40ad ON public.exchange_items(replacement_product_id,replacement_variant_id);
CREATE INDEX p1_fk_exchange_items_replacement_order_id ON public.exchange_items(replacement_order_id);
CREATE INDEX p1_fk_guest_order_access_order_id ON public.guest_order_access(order_id);
CREATE INDEX p1_fk_inventory_items_product_id_variant_id ON public.inventory_items(product_id,variant_id);
CREATE INDEX p1_fk_inventory_movements_actor_id ON public.inventory_movements(actor_id);
CREATE INDEX p1_fk_inventory_reservations_inventory_item_id ON public.inventory_reservations(inventory_item_id);
CREATE INDEX p1_fk_invoices_order_id ON public.invoices(order_id);
CREATE INDEX p1_fk_invoices_original_invoice_id ON public.invoices(original_invoice_id);
CREATE INDEX p1_fk_notification_delivery_attempts_notification_id ON public.notification_delivery_attempts(notification_id);
CREATE INDEX p1_fk_order_item_adjustments_order_id_order_item_id ON public.order_item_adjustments(order_id,order_item_id);
CREATE INDEX p1_fk_order_items_product_id_variant_id ON public.order_items(product_id,variant_id);
CREATE INDEX p1_fk_order_status_history_actor_id ON public.order_status_history(actor_id);
CREATE INDEX p1_fk_order_status_history_order_id ON public.order_status_history(order_id);
CREATE INDEX p1_fk_order_tax_lines_order_id_order_item_id ON public.order_tax_lines(order_id,order_item_id);
CREATE INDEX p1_fk_payment_events_payment_id ON public.payment_events(payment_id);
CREATE INDEX p1_fk_privacy_requests_customer_id ON public.privacy_requests(customer_id);
CREATE INDEX p1_fk_privacy_requests_handled_by ON public.privacy_requests(handled_by);
CREATE INDEX p1_fk_product_promotions_product_id_variant_id ON public.product_promotions(product_id,variant_id);
CREATE INDEX p1_fk_product_reviews_order_item_id ON public.product_reviews(order_item_id);
CREATE INDEX p1_fk_product_reviews_product_id ON public.product_reviews(product_id);
CREATE INDEX p1_fk_refunds_order_id_payment_id ON public.refunds(order_id,payment_id);
CREATE INDEX p1_fk_refunds_order_id_return_item_id ON public.refunds(order_id,return_item_id);
CREATE INDEX p1_fk_refunds_approved_by ON public.refunds(approved_by);
CREATE INDEX p1_fk_refunds_processed_by ON public.refunds(processed_by);
CREATE INDEX p1_fk_restock_subscriptions_customer_id ON public.restock_subscriptions(customer_id);
CREATE INDEX p1_fk_restock_subscriptions_inventory_item_id ON public.restock_subscriptions(inventory_item_id);
CREATE INDEX p1_fk_return_inspections_inspector_id ON public.return_inspections(inspector_id);
CREATE INDEX p1_fk_return_inspections_return_item_id ON public.return_inspections(return_item_id);
CREATE INDEX p1_fk_return_request_items_order_id_order_item_id ON public.return_request_items(order_id,order_item_id);
CREATE INDEX p1_fk_return_request_items_order_id_request_id ON public.return_request_items(order_id,request_id);
CREATE INDEX p1_fk_return_request_items_exception_approved_by ON public.return_request_items(exception_approved_by);
CREATE INDEX p1_fk_return_requests_customer_id ON public.return_requests(customer_id);
CREATE INDEX p1_fk_return_requests_reviewed_by ON public.return_requests(reviewed_by);
CREATE INDEX p1_fk_return_shipments_request_id ON public.return_shipments(request_id);
CREATE INDEX p1_fk_return_status_history_request_id_return_item_id ON public.return_status_history(request_id,return_item_id);
CREATE INDEX p1_fk_return_status_history_actor_id ON public.return_status_history(actor_id);
CREATE INDEX p1_fk_shipment_items_order_id_order_item_id ON public.shipment_items(order_id,order_item_id);
CREATE INDEX p1_fk_shipment_items_order_id_shipment_id ON public.shipment_items(order_id,shipment_id);
CREATE INDEX p1_fk_shipment_status_history_actor_id ON public.shipment_status_history(actor_id);
CREATE INDEX p1_fk_shipment_status_history_shipment_id ON public.shipment_status_history(shipment_id);
CREATE INDEX p1_fk_shipments_created_by ON public.shipments(created_by);
CREATE INDEX p1_fk_support_ticket_messages_author_id ON public.support_ticket_messages(author_id);
CREATE INDEX p1_fk_support_ticket_messages_ticket_id ON public.support_ticket_messages(ticket_id);
CREATE INDEX p1_fk_support_tickets_assigned_to ON public.support_tickets(assigned_to);
CREATE INDEX p1_fk_support_tickets_customer_id ON public.support_tickets(customer_id);
CREATE INDEX p1_fk_support_tickets_order_id ON public.support_tickets(order_id);
CREATE INDEX p1_fk_wishlist_items_product_id_variant_id ON public.wishlist_items(product_id,variant_id);
COMMIT;
