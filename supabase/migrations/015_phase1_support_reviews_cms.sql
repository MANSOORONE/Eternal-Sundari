-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.support_tickets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),ticket_number text NOT NULL UNIQUE,customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,order_id uuid REFERENCES public.orders(id),contact jsonb,category text NOT NULL,subject text NOT NULL,status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','pending','resolved','closed')),priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.support_ticket_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),ticket_id uuid NOT NULL REFERENCES public.support_tickets(id),author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,visibility text NOT NULL CHECK(visibility IN ('customer','internal')),body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.product_reviews(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),product_id uuid NOT NULL REFERENCES public.products(id),customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,order_item_id uuid REFERENCES public.order_items(id),rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),title text,body text,verified_purchase boolean NOT NULL DEFAULT false,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected','archived')),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(customer_id,order_item_id));
CREATE TABLE public.cms_pages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text NOT NULL UNIQUE,title text NOT NULL,status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),published_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.cms_sections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),page_id uuid NOT NULL REFERENCES public.cms_pages(id),section_type text NOT NULL,content jsonb NOT NULL DEFAULT '{}',sort_order integer NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT false);
CREATE TABLE public.banners(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL,media_path text NOT NULL,link_url text,sort_order integer NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT false,starts_at timestamptz,ends_at timestamptz);
CREATE TABLE public.collections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text NOT NULL UNIQUE,name text NOT NULL,description text,status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')));
CREATE TABLE public.collection_products(collection_id uuid NOT NULL REFERENCES public.collections(id),product_id uuid NOT NULL REFERENCES public.products(id),sort_order integer NOT NULL DEFAULT 0,PRIMARY KEY(collection_id,product_id));

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_tickets FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO service_role;

ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_ticket_messages FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.support_ticket_messages TO service_role;

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_reviews FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.product_reviews TO service_role;

ALTER TABLE public.cms_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cms_pages FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cms_pages TO service_role;

ALTER TABLE public.cms_sections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cms_sections FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cms_sections TO service_role;

ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.banners FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.banners TO service_role;

ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.collections FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.collections TO service_role;

ALTER TABLE public.collection_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.collection_products FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.collection_products TO service_role;
COMMIT;
