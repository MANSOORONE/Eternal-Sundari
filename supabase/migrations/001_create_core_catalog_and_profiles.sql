-- ==============================================================================
-- ETERNAL SUNDARI — CORE CATALOG, PROFILES, ORDER ID GENERATOR & RLS
-- Migration: 001_create_core_catalog_and_profiles.sql
-- Architecture: UUID Technical Identity + Human-Readable Business Identity
-- Security: Variant Stock Hiding & Profile Role Escalation Prevention
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. UTILITY & SECURITY TRIGGER FUNCTIONS

-- 2.1 Timestamp update handler
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2.2 Admin role verifier (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT role INTO v_role
  FROM public.profiles
  WHERE id = auth.uid();

  RETURN (v_role = 'admin');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 3. CATEGORIES TABLE (Hierarchical Structure with UUID PK + Business ID)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id TEXT NOT NULL UNIQUE, -- Business ID: Cat_Sarees, Sub_Cat_Saree_Silk
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  parent_id UUID NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  description TEXT,
  image_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. PRODUCTS TABLE (UUID Technical PK + Business ID)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL UNIQUE, -- Business ID: Prod_[Category]_[Subcategory]_[Seq]
  legacy_id TEXT UNIQUE,           -- Legacy ID traceability: prod_sar_001
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  subcategory_id UUID NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  subcategory TEXT,                -- Denormalized display text
  brand TEXT NOT NULL DEFAULT 'Eternal Sundari',
  description TEXT,
  short_description TEXT,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  compare_price NUMERIC(10, 2) CHECK (compare_price >= 0),
  discount_percentage INTEGER DEFAULT 0 CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
  currency TEXT NOT NULL DEFAULT 'INR',
  fabric TEXT,
  occasion TEXT,
  care_instructions TEXT,
  featured BOOLEAN NOT NULL DEFAULT false,
  bestseller BOOLEAN NOT NULL DEFAULT false,
  new_arrival BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  seo_title TEXT,
  seo_description TEXT,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 5. PRODUCT VARIANTS TABLE (UUID Technical PK + Business ID)
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id TEXT NOT NULL UNIQUE,  -- Business ID: Var_[Subcategory]_[Seq]_[Color]_[Size]
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_key TEXT NOT NULL UNIQUE, -- Legacy Client Key: ${sku}-${colorCode}-${size}
  sku TEXT NOT NULL,
  color_name TEXT NOT NULL,
  color_hex TEXT NOT NULL,
  color_code TEXT NOT NULL,
  size TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 6. PRODUCT IMAGES TABLE (UUID Technical PK + Business ID)
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id TEXT NOT NULL UNIQUE, -- Business ID: Img_[Subcategory]_[Seq]_[Num]
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  alt_text TEXT,
  is_thumbnail BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. PROFILES TABLE (Supabase Auth UUID PK + Business Customer/Admin IDs)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY,
  customer_id TEXT UNIQUE, -- Business ID: Cust_001
  admin_id TEXT UNIQUE,    -- Business ID: Admin_001
  email TEXT NOT NULL,
  full_name TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Conditionally attach FK to auth.users if Supabase auth schema is present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN
    ALTER TABLE public.profiles
      DROP CONSTRAINT IF EXISTS fk_profiles_auth_users,
      ADD CONSTRAINT fk_profiles_auth_users
      FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 8. ORDER ID GENERATOR: ATOMIC DAILY COUNTER MECHANISM
-- Order format: Order_DD_MM_YYYY_0001
CREATE TABLE IF NOT EXISTS public.daily_order_counters (
  order_date DATE PRIMARY KEY,
  last_sequence INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.generate_daily_order_id(p_date DATE DEFAULT CURRENT_DATE)
RETURNS TEXT AS $$
DECLARE
  v_seq INTEGER;
  v_date_str TEXT;
BEGIN
  -- Atomically upsert and increment the sequence for the given calendar date
  INSERT INTO public.daily_order_counters (order_date, last_sequence)
  VALUES (p_date, 1)
  ON CONFLICT (order_date)
  DO UPDATE SET last_sequence = public.daily_order_counters.last_sequence + 1
  RETURNING last_sequence INTO v_seq;

  -- Format date as DD_MM_YYYY (e.g. 04_10_2026)
  v_date_str := to_char(p_date, 'DD_MM_YYYY');

  -- Return format: Order_DD_MM_YYYY_0001
  RETURN 'Order_' || v_date_str || '_' || lpad(v_seq::text, 4, '0');
END;
$$ LANGUAGE plpgsql;

-- 9. PERFORMANCE & RELATIONSHIP INDEXES
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.categories (parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories (slug);
CREATE INDEX IF NOT EXISTS idx_categories_active ON public.categories (active);

CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_subcategory_id ON public.products (subcategory_id);
CREATE INDEX IF NOT EXISTS idx_products_slug ON public.products (slug);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products (sku);
CREATE INDEX IF NOT EXISTS idx_products_active ON public.products (active);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products (featured);
CREATE INDEX IF NOT EXISTS idx_products_new_arrival ON public.products (new_arrival);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON public.product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_variant_key ON public.product_variants (variant_key);
CREATE INDEX IF NOT EXISTS idx_product_variants_active ON public.product_variants (active);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON public.product_images (product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_sort_order ON public.product_images (sort_order);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

-- ==============================================================================
-- 10. ROW LEVEL SECURITY (RLS) POLICIES & DEFENSE-IN-DEPTH
-- ==============================================================================

-- Enable RLS across all tables
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 10.1 CATEGORIES POLICIES
CREATE POLICY "Allow public read active categories"
  ON public.categories
  FOR SELECT
  USING (active = true);

CREATE POLICY "Allow admin full access to categories"
  ON public.categories
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 10.2 PRODUCTS POLICIES
CREATE POLICY "Allow public read active products"
  ON public.products
  FOR SELECT
  USING (active = true);

CREATE POLICY "Allow admin full access to products"
  ON public.products
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 10.3 PRODUCT IMAGES POLICIES
CREATE POLICY "Allow public read product images"
  ON public.product_images
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id
      AND p.active = true
    )
  );

CREATE POLICY "Allow admin full access to product images"
  ON public.product_images
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 10.4 PRODUCT VARIANTS POLICIES (STOCK & INVENTORY PROTECTION)
-- STRICT MANDATE: NO public/anonymous SELECT policy on public.product_variants.
-- Raw stock, SKU, and variant_key are NOT publicly exposed directly via Supabase.
-- Inventory reads must route authoritatively through FastAPI backend / Service Role.
CREATE POLICY "Allow admin full access to product variants"
  ON public.product_variants
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 10.5 PROFILES POLICIES & ROLE ESCALATION HARDENING
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Admins can view all profiles"
  ON public.profiles
  FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Users can insert own profile"
  ON public.profiles
  FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND (role IS NULL OR role = 'customer')
  );

CREATE POLICY "Users can update own profile non-role fields"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
      OR public.is_admin()
    )
  );

CREATE POLICY "Admins can manage all profiles"
  ON public.profiles
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 10.6 DEFENSE-IN-DEPTH TRIGGER: PREVENT PROFILE ROLE ESCALATION & ENFORCE IMMUTABILITY
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER AS $$
BEGIN
  -- If role is being changed
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can modify profile roles.';
    END IF;
  END IF;

  -- Protect customer_id and admin_id from being overwritten/reused once assigned
  IF OLD.customer_id IS NOT NULL AND NEW.customer_id IS DISTINCT FROM OLD.customer_id THEN
    RAISE EXCEPTION 'Immutable identifier: customer_id cannot be modified.';
  END IF;

  IF OLD.admin_id IS NOT NULL AND NEW.admin_id IS DISTINCT FROM OLD.admin_id THEN
    RAISE EXCEPTION 'Immutable identifier: admin_id cannot be modified.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_profile_role_escalation ON public.profiles;

CREATE TRIGGER trg_prevent_profile_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_escalation();
