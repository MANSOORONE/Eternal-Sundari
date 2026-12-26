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
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO service_role;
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
CREATE POLICY phase1_public_products ON public.products AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (active AND publication_status='published');
GRANT SELECT ON public.product_images TO anon, authenticated;
CREATE POLICY phase1_public_product_images ON public.product_images AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id=product_id AND p.active AND p.publication_status='published'));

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
-- Do not revoke is_admin execution blindly: existing public catalogue RLS uses it.
COMMIT;
