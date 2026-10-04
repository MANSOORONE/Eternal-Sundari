-- ============================================================================
-- ETERNAL SUNDARI — PHASE 4.8
-- Launch Catalog Authority + Saree-First Business Configuration
--
-- Runtime catalog remains database-backed. This migration:
--   1. Makes the launch catalog Sarees-only.
--   2. Defines the six launch Saree subcategories.
--   3. Reclassifies the existing launch Saree product as Banarasi Sarees.
--   4. Deactivates non-launch products/categories without deleting them.
--   5. Enforces category/subcategory hierarchy integrity.
--
-- IMPORTANT: Existing business IDs are not renamed or reused.
-- ============================================================================

-- 1. Keep future top-level categories in the database, but inactive at launch.
UPDATE public.categories
SET active = CASE WHEN category_id = 'Cat_Sarees' THEN true ELSE false END,
    updated_at = now()
WHERE parent_id IS NULL;

-- 2. Deactivate the old Saree taxonomy that is no longer part of launch.
UPDATE public.categories
SET active = false,
    updated_at = now()
WHERE parent_id = (
  SELECT id FROM public.categories WHERE category_id = 'Cat_Sarees'
)
AND category_id IN (
  'Sub_Cat_Saree_Silk',
  'Sub_Cat_Saree_Daily_Wear',
  'Sub_Cat_Saree_Cotton'
);

-- 3. Create/activate the six launch subcategories.
INSERT INTO public.categories (
  category_id, name, slug, parent_id, description, image_url, sort_order, active
)
SELECT
  v.category_id,
  v.name,
  v.slug,
  parent.id,
  v.description,
  v.image_url,
  v.sort_order,
  true
FROM (
  VALUES
    ('Sub_Cat_Saree_Regular', 'Regular Sarees', 'regular-sarees', 'Graceful sarees for everyday elegance and versatile occasions.', NULL, 1),
    ('Sub_Cat_Saree_Fancy', 'Fancy Sarees', 'fancy-sarees', 'Statement sarees for celebrations, parties, and special occasions.', NULL, 2),
    ('Sub_Cat_Saree_Pattu', 'Pattu Sarees', 'pattu-sarees', 'Traditional silk sarees celebrating South Indian heritage and craftsmanship.', NULL, 3),
    ('Sub_Cat_Saree_Tissue', 'Tissue Sarees', 'tissue-sarees', 'Light-catching tissue weaves with an elegant festive drape.', NULL, 4),
    ('Sub_Cat_Saree_Organza', 'Organza Sarees', 'organza-sarees', 'Lightweight, refined organza sarees with an airy silhouette.', NULL, 5),
    ('Sub_Cat_Saree_Banarasi', 'Banarasi Sarees', 'banarasi-sarees', 'Rich Banarasi weaves inspired by timeless Indian royal heritage.', NULL, 6)
) AS v(category_id, name, slug, description, image_url, sort_order)
CROSS JOIN (
  SELECT id FROM public.categories WHERE category_id = 'Cat_Sarees'
) AS parent
ON CONFLICT (category_id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  parent_id = EXCLUDED.parent_id,
  description = EXCLUDED.description,
  image_url = EXCLUDED.image_url,
  sort_order = EXCLUDED.sort_order,
  active = true,
  updated_at = now();

-- 4. Existing Saree launch product: preserve its immutable business ID,
--    but make its current DB relationship authoritative and classify it as Banarasi.
UPDATE public.products p
SET category_id = c.id,
    subcategory_id = s.id,
    subcategory = s.name,
    active = true,
    updated_at = now()
FROM public.categories c
JOIN public.categories s
  ON s.category_id = 'Sub_Cat_Saree_Banarasi'
WHERE c.category_id = 'Cat_Sarees'
  AND p.product_id = 'Prod_Saree_Silk_001';

-- 5. Deactivate all non-Saree products for launch.
UPDATE public.products p
SET active = false,
    updated_at = now()
WHERE p.category_id <> (
  SELECT id FROM public.categories WHERE category_id = 'Cat_Sarees'
);

-- 6. Deactivate products that reference an inactive Saree subcategory.
UPDATE public.products p
SET active = false,
    updated_at = now()
WHERE p.category_id = (
  SELECT id FROM public.categories WHERE category_id = 'Cat_Sarees'
)
AND p.subcategory_id IS NOT NULL
AND NOT EXISTS (
  SELECT 1
  FROM public.categories s
  WHERE s.id = p.subcategory_id
    AND s.parent_id = p.category_id
    AND s.active = true
);

-- 7. Enforce category/subcategory relationship at database level.
CREATE OR REPLACE FUNCTION public.validate_product_category_hierarchy()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.subcategory_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.categories sub
      WHERE sub.id = NEW.subcategory_id
        AND sub.parent_id = NEW.category_id
    ) THEN
      RAISE EXCEPTION 'Product subcategory must belong to the selected parent category';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql
SET search_path = public;

DROP TRIGGER IF EXISTS trg_validate_product_category_hierarchy ON public.products;
CREATE TRIGGER trg_validate_product_category_hierarchy
  BEFORE INSERT OR UPDATE OF category_id, subcategory_id
  ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_product_category_hierarchy();

-- 8. Harden SECURITY DEFINER admin helper against search_path manipulation.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT p.role INTO v_role
  FROM public.profiles AS p
  WHERE p.id = auth.uid();

  RETURN (v_role = 'admin');
END;
$$ LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public;

-- 9. Useful launch-catalog indexes.
CREATE INDEX IF NOT EXISTS idx_categories_active_parent_sort
  ON public.categories (active, parent_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_products_active_category_subcategory
  ON public.products (active, category_id, subcategory_id);

-- 10. Launch invariant checks.
DO $$
DECLARE
  saree_id UUID;
  active_parent_count INTEGER;
  active_saree_subcategory_count INTEGER;
BEGIN
  SELECT id INTO saree_id
  FROM public.categories
  WHERE category_id = 'Cat_Sarees';

  SELECT count(*) INTO active_parent_count
  FROM public.categories
  WHERE parent_id IS NULL AND active = true;

  SELECT count(*) INTO active_saree_subcategory_count
  FROM public.categories
  WHERE parent_id = saree_id AND active = true;

  IF saree_id IS NULL THEN
    RAISE EXCEPTION 'Launch catalog invariant failed: Cat_Sarees is missing';
  END IF;

  IF active_parent_count <> 1 THEN
    RAISE EXCEPTION 'Launch catalog invariant failed: expected exactly one active top-level category';
  END IF;

  IF active_saree_subcategory_count <> 6 THEN
    RAISE EXCEPTION 'Launch catalog invariant failed: expected exactly six active Saree subcategories';
  END IF;
END;
$$;
