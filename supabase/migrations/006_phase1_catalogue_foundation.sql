-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
-- Fail early, before any schema changes. 005 is a separately reviewed prerequisite.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['categories','products','product_variants','product_images','profiles','customer_id_counter','daily_order_counters','customer_addresses'] LOOP
  IF to_regclass('public.'||t) IS NULL THEN RAISE EXCEPTION 'Missing baseline table: % (review migrations 001–005)',t; END IF;
 END LOOP;
 IF (SELECT count(*) FROM public.products)<>3 OR (SELECT count(*) FROM public.product_variants)<>18 OR (SELECT coalesce(sum(stock),0) FROM public.product_variants)<>64 THEN
  RAISE EXCEPTION 'Approved catalogue snapshot has drifted; stop before Phase 1';
 END IF;
END $$;
ALTER TABLE public.categories ADD COLUMN seo_title text, ADD COLUMN seo_description text, ADD COLUMN featured boolean NOT NULL DEFAULT false, ADD COLUMN archived_at timestamptz;
ALTER TABLE public.products ADD COLUMN legacy_sku text, ADD COLUMN publication_status text CHECK (publication_status IN ('draft','published','archived')), ADD COLUMN product_type text NOT NULL DEFAULT 'physical' CHECK (product_type='physical'), ADD COLUMN return_policy text NOT NULL DEFAULT 'returnable' CHECK (return_policy IN ('returnable','non_returnable')), ADD COLUMN return_policy_reason text, ADD COLUMN hsn_code text, ADD COLUMN weight_grams integer CHECK(weight_grams>0), ADD COLUMN published_at timestamptz, ADD COLUMN archived_at timestamptz;
UPDATE public.products SET publication_status=CASE WHEN active THEN 'published' ELSE 'draft' END, published_at=CASE WHEN active THEN created_at END;
ALTER TABLE public.products ALTER COLUMN active SET DEFAULT false, ALTER COLUMN publication_status SET DEFAULT 'draft', ALTER COLUMN publication_status SET NOT NULL, ADD CONSTRAINT phase1_product_visibility CHECK (active=(publication_status='published'));
ALTER TABLE public.product_variants ADD COLUMN legacy_sku text, ADD COLUMN price_override numeric(12,2) CHECK(price_override>=0), ADD COLUMN attributes jsonb NOT NULL DEFAULT '{}', ADD CONSTRAINT phase1_variant_product_pair UNIQUE(product_id,id);
ALTER TABLE public.product_images ADD COLUMN media_type text NOT NULL DEFAULT 'image' CHECK(media_type IN ('image','video','external_video')), ADD COLUMN storage_bucket text, ADD COLUMN storage_path text, ADD COLUMN is_primary boolean NOT NULL DEFAULT false, ADD COLUMN created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL, ADD CHECK ((storage_bucket IS NULL)=(storage_path IS NULL));
CREATE UNIQUE INDEX phase1_one_primary_media ON public.product_images(product_id) WHERE is_primary;
CREATE INDEX phase1_products_publication ON public.products(publication_status,category_id);
CREATE INDEX phase1_variant_product ON public.product_variants(product_id);
COMMIT;
