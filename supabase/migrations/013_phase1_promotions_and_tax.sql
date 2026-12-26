-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.coupons(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL UNIQUE CHECK(code=upper(trim(code)) AND length(code)>0),discount_type text NOT NULL CHECK(discount_type IN ('percentage','fixed')),discount_value numeric(12,2) NOT NULL CHECK(discount_value>0 AND (discount_type<>'percentage' OR discount_value<=100)),min_order numeric(12,2) NOT NULL DEFAULT 0 CHECK(min_order>=0),max_discount numeric(12,2) CHECK(max_discount>0),usage_limit integer CHECK(usage_limit>0),per_customer_limit integer CHECK(per_customer_limit>0),valid_from timestamptz NOT NULL,valid_until timestamptz NOT NULL CHECK(valid_until>valid_from),active boolean NOT NULL DEFAULT false);
CREATE TABLE public.coupon_redemptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),coupon_id uuid NOT NULL REFERENCES public.coupons(id),order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id),customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,guest_identity_hash text,discount_amount numeric(12,2) NOT NULL CHECK(discount_amount>=0),status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','redeemed','released')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.product_promotions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),product_id uuid NOT NULL REFERENCES public.products(id),variant_id uuid,discount_type text NOT NULL CHECK(discount_type IN ('percentage','fixed')),discount_value numeric(12,2) NOT NULL CHECK(discount_value>0 AND (discount_type<>'percentage' OR discount_value<=100)),starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),priority integer NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT false,FOREIGN KEY(product_id,variant_id) REFERENCES public.product_variants(product_id,id));
CREATE TABLE public.campaigns(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,slug text NOT NULL UNIQUE,starts_at timestamptz,ends_at timestamptz,active boolean NOT NULL DEFAULT false,CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at>starts_at));
CREATE TABLE public.campaign_products(campaign_id uuid NOT NULL REFERENCES public.campaigns(id),product_id uuid NOT NULL REFERENCES public.products(id),PRIMARY KEY(campaign_id,product_id));
CREATE TABLE public.tax_categories(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL UNIQUE,name text NOT NULL,hsn_code text,active boolean NOT NULL DEFAULT false);
ALTER TABLE public.products ADD COLUMN tax_category_id uuid REFERENCES public.tax_categories(id);
CREATE TABLE public.tax_rates(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tax_category_id uuid NOT NULL REFERENCES public.tax_categories(id),region text NOT NULL,component text NOT NULL CHECK(component IN ('CGST','SGST','IGST','CESS')),rate numeric(7,4) NOT NULL CHECK(rate>=0 AND rate<=100),effective_from date NOT NULL,effective_to date CHECK(effective_to>effective_from),active boolean NOT NULL DEFAULT false,UNIQUE(tax_category_id,region,component,effective_from));
CREATE TABLE public.order_tax_lines(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),order_item_id uuid,component text NOT NULL CHECK(component IN ('CGST','SGST','IGST','CESS')),rate numeric(7,4) NOT NULL CHECK(rate>=0),taxable_amount numeric(12,2) NOT NULL CHECK(taxable_amount>=0),tax_amount numeric(12,2) NOT NULL CHECK(tax_amount>=0),FOREIGN KEY(order_id,order_item_id) REFERENCES public.order_items(order_id,id));
CREATE TABLE public.invoices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),invoice_number text NOT NULL UNIQUE,order_id uuid NOT NULL REFERENCES public.orders(id),document_type text NOT NULL DEFAULT 'invoice' CHECK(document_type IN ('invoice','credit_note')),original_invoice_id uuid REFERENCES public.invoices(id),issued_at timestamptz NOT NULL DEFAULT now(),billing_snapshot jsonb NOT NULL,amount_snapshot jsonb NOT NULL,storage_path text,CHECK(document_type<>'credit_note' OR original_invoice_id IS NOT NULL));

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.coupons FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.coupons TO service_role;

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.coupon_redemptions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.coupon_redemptions TO service_role;

ALTER TABLE public.product_promotions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_promotions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.product_promotions TO service_role;

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.campaigns FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.campaigns TO service_role;

ALTER TABLE public.campaign_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.campaign_products FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.campaign_products TO service_role;

ALTER TABLE public.tax_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tax_categories FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.tax_categories TO service_role;

ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tax_rates FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.tax_rates TO service_role;

ALTER TABLE public.order_tax_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_tax_lines FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.order_tax_lines TO service_role;

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.invoices FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.invoices TO service_role;
COMMIT;
