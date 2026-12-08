-- ============================================================================
-- ETERNAL SUNDARI — PHASE 4.8
-- Launch Catalog Authority + Saree-First Business Configuration
-- Migration: 002_launch_saree_catalog_and_integrity.sql
--
-- This migration is self-contained:
--   PART 1: Seeds the base catalog data (categories, subcategories, products,
--           variants, images) with locked UUIDs and business IDs idempotently.
--   PART 2: Establishes launch catalog authority (Sarees-only, six launch
--           subcategories, Banarasi classification, trigger hierarchy integrity,
--           is_admin hardening, launch indexes, and invariant validation).
--
-- IMPORTANT:
-- Existing business IDs are strictly preserved.
-- Technical UUIDs use deterministic valid UUID values and are preserved
-- consistently across all foreign-key references.
-- ============================================================================

-- ============================================================================
-- PART 1: BASE CATALOG POPULATION (IDEMPOTENT)
-- ============================================================================

-- 1. Base Main Categories
INSERT INTO public.categories (id, category_id, name, slug, parent_id, description, image_url, sort_order, active)
VALUES
  (
    'c0000001-0000-0000-0000-000000000001',
    'Cat_Sarees',
    'Sarees',
    'sarees',
    NULL,
    'Handcrafted heirlooms, Banarasi katan silks, and traditional royal drapes.',
    'assets/traditional.jpg',
    1,
    true
  ),
  (
    'c0000001-0000-0000-0000-000000000002',
    'Cat_Kurtis',
    'Kurtis',
    'kurtis',
    NULL,
    'Tiered silhouettes, Chanderi silks, and delicate Resham and Gota Patti craftsmanship.',
    'assets/casual.jpg',
    2,
    true
  ),
  (
    'c0000001-0000-0000-0000-000000000003',
    'Cat_Western_Wear',
    'Western Wear',
    'western-wear',
    NULL,
    'Contemporary Indo-Western evening gowns, pleated capes, and couture silhouettes.',
    'assets/premium.jpg',
    3,
    true
  )
ON CONFLICT (category_id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  description = EXCLUDED.description,
  image_url = EXCLUDED.image_url,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active;

-- 2. Base Subcategories (Sarees, Kurtis, Western Wear)
INSERT INTO public.categories (id, category_id, name, slug, parent_id, description, image_url, sort_order, active)
VALUES
  -- 2.1 Original Saree Subcategories
  (
    'c0000002-0000-0000-0000-000000000001',
    'Sub_Cat_Saree_Silk',
    'Silk Sarees',
    'saree-silk',
    'c0000001-0000-0000-0000-000000000001',
    'Pure katan Mulberry silk and Banarasi weaves.',
    NULL,
    1,
    true
  ),
  (
    'c0000002-0000-0000-0000-000000000002',
    'Sub_Cat_Saree_Fancy',
    'Fancy Sarees',
    'saree-fancy',
    'c0000001-0000-0000-0000-000000000001',
    'Occasion and celebratory decorative drapes.',
    NULL,
    2,
    true
  ),
  (
    'c0000002-0000-0000-0000-000000000003',
    'Sub_Cat_Saree_Daily_Wear',
    'Daily Wear Sarees',
    'saree-daily-wear',
    'c0000001-0000-0000-0000-000000000001',
    'Graceful lightweight everyday sarees.',
    NULL,
    3,
    true
  ),
  (
    'c0000002-0000-0000-0000-000000000004',
    'Sub_Cat_Saree_Cotton',
    'Cotton Sarees',
    'saree-cotton',
    'c0000001-0000-0000-0000-000000000001',
    'Breathable artisan-spun cotton weaves.',
    NULL,
    4,
    true
  ),
  (
    'c0000002-0000-0000-0000-000000000005',
    'Sub_Cat_Saree_Organza',
    'Organza Sarees',
    'saree-organza',
    'c0000001-0000-0000-0000-000000000001',
    'Translucent lightweight organza textiles.',
    NULL,
    5,
    true
  ),

  -- 2.2 Subcategories under Cat_Kurtis
  (
    'c0000002-0000-0000-0000-000000000010',
    'Sub_Cat_Kurti_Anarkali',
    'Anarkali Sets',
    'kurti-anarkali',
    'c0000001-0000-0000-0000-000000000002',
    'Tiered flared silhouettes and royal Anarkali sets.',
    NULL,
    1,
    true
  ),

  -- 2.3 Subcategories under Cat_Western_Wear
  (
    'c0000002-0000-0000-0000-000000000020',
    'Sub_Cat_Western_Gowns',
    'Indo-Western Gowns',
    'western-gowns',
    'c0000001-0000-0000-0000-000000000003',
    'Couture Indo-Western draped cape evening gowns.',
    NULL,
    1,
    true
  )
ON CONFLICT (category_id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  parent_id = EXCLUDED.parent_id,
  description = EXCLUDED.description,
  image_url = EXCLUDED.image_url,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active;

-- 3. Base Products (3 Products with Technical UUID PK + Locked Business IDs)
INSERT INTO public.products (
  id,
  product_id,
  legacy_id,
  sku,
  name,
  slug,
  category_id,
  subcategory_id,
  subcategory,
  brand,
  description,
  short_description,
  price,
  compare_price,
  discount_percentage,
  currency,
  fabric,
  occasion,
  care_instructions,
  featured,
  bestseller,
  new_arrival,
  active,
  seo_title,
  seo_description,
  tags,
  created_at,
  updated_at
)
VALUES
  (
    '10000001-0000-0000-0000-000000000001',
    'Prod_Saree_Silk_001',
    'prod_sar_001',
    'ES-SAR-001',
    'Maharani Crimson Banarasi Silk Saree',
    'maharani-crimson-banarasi-silk-saree',
    'c0000001-0000-0000-0000-000000000001', -- Cat_Sarees
    'c0000002-0000-0000-0000-000000000001', -- Sub_Cat_Saree_Silk
    'Banarasi Silk',
    'Eternal Sundari',
    'Handcrafted with immaculate precision by master artisans in Varanasi, the Maharani Crimson Saree is woven from pure Mulberry katan silk. Adorned with intricate antique zari kadwa floral motifs across the drape and a lavishly woven pallu depicting royal Indian heritage motifs, this heirloom piece exudes regal grace for high occasions.',
    'Pure katan Banarasi silk saree handwoven with antique gold zari floral jall and an ornate pallu.',
    28500.00,
    34000.00,
    16,
    'INR',
    '100% Pure Katan Mulberry Silk',
    'Bridal & Wedding Reception',
    'Strictly Dry Clean Only. Store wrapped in pure unbleached muslin cloth away from direct sunlight.',
    true,
    true,
    false,
    true,
    'Maharani Crimson Banarasi Silk Saree | Eternal Sundari',
    'Buy authentic handloom Banarasi silk saree in Crimson Red with antique gold zari weaving. Heirloom luxury from Eternal Sundari.',
    ARRAY['bridal', 'heritage', 'handloom', 'banarasi', 'silk'],
    '2026-08-15T10:00:00.000Z',
    '2026-09-20T14:30:00.000Z'
  ),
  (
    '10000001-0000-0000-0000-000000000002',
    'Prod_Kurti_Anarkali_001',
    'prod_krt_002',
    'ES-KRT-002',
    'Gulmohar Chanderi Anarkali Kurti Set',
    'gulmohar-chanderi-anarkali-kurti-set',
    'c0000001-0000-0000-0000-000000000002', -- Cat_Kurtis
    'c0000002-0000-0000-0000-000000000010', -- Sub_Cat_Kurti_Anarkali
    'Anarkali Sets',
    'Eternal Sundari',
    'Crafted from whisper-light Chanderi silk cotton, the Gulmohar Anarkali Kurti features delicate tone-on-tone Resham thread embroidery, subtle Gota Patti hand-finishings around the neckline, and flowing tiered panels. Paired with tailored cigarette trousers and a sheer organza dupatta hand-sprinkled with mukaish work.',
    'Tiered Chanderi silk anarkali kurti set with delicate hand gota work and matching organza dupatta.',
    14200.00,
    16500.00,
    14,
    'INR',
    'Chanderi Silk Cotton Kurti with Pure Organza Dupatta',
    'Mehendi, Sangeet & Intimate Festive Celebrations',
    'Dry Clean Recommended. Mild iron on reverse over organza drape.',
    true,
    false,
    true,
    true,
    'Gulmohar Chanderi Anarkali Kurti Set | Eternal Sundari',
    'Shop handcrafted Dusty Rose and Ivory Chanderi Anarkali Kurti sets with organza dupatta for festive celebrations.',
    ARRAY['festive', 'chanderi', 'anarkali', 'gota-patti', 'pastel'],
    '2026-09-01T08:30:00.000Z',
    '2026-09-25T11:15:00.000Z'
  ),
  (
    '10000001-0000-0000-0000-000000000003',
    'Prod_Western_Gowns_001',
    'prod_wst_003',
    'ES-WST-003',
    'Noor Draped Cape Evening Gown',
    'noor-draped-cape-evening-gown',
    'c0000001-0000-0000-0000-000000000003', -- Cat_Western_Wear
    'c0000002-0000-0000-0000-000000000020', -- Sub_Cat_Western_Gowns
    'Indo-Western Gowns',
    'Eternal Sundari',
    'A striking modern silhouette celebrating contemporary Indian couture. The Noor Evening Gown features a sculpted crepe column base crowned with an asymmetrical sweeping cape overlay of micro-pleated tissue organza. Hand-encrusted cutdana and Swarovski crystal accents along the shoulder create an ethereal focal point for black-tie galas.',
    'Sculpted crepe column gown featuring an ethereal pleated organza cape and hand-embellished crystal shoulder motif.',
    32000.00,
    32000.00,
    0,
    'INR',
    'Italian Crepe with Micro-Pleated Tissue Organza Cape',
    'Cocktails, Black-Tie Soirées & Modern Receptions',
    'Professional Dry Clean Only. Store on padded hanger in garment bag.',
    false,
    true,
    true,
    true,
    'Noor Draped Cape Evening Gown | Eternal Sundari',
    'Indo-Western couture evening gown with pleated cape and crystal shoulder embellishments by Eternal Sundari.',
    ARRAY['indo-western', 'evening-gown', 'cape', 'couture', 'black-tie'],
    '2026-09-10T12:00:00.000Z',
    '2026-09-26T09:45:00.000Z'
  )
ON CONFLICT (product_id) DO UPDATE SET
  legacy_id = EXCLUDED.legacy_id,
  sku = EXCLUDED.sku,
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  category_id = EXCLUDED.category_id,
  subcategory_id = EXCLUDED.subcategory_id,
  subcategory = EXCLUDED.subcategory,
  price = EXCLUDED.price,
  compare_price = EXCLUDED.compare_price,
  discount_percentage = EXCLUDED.discount_percentage,
  description = EXCLUDED.description,
  short_description = EXCLUDED.short_description,
  fabric = EXCLUDED.fabric,
  occasion = EXCLUDED.occasion,
  care_instructions = EXCLUDED.care_instructions,
  featured = EXCLUDED.featured,
  bestseller = EXCLUDED.bestseller,
  new_arrival = EXCLUDED.new_arrival,
  active = EXCLUDED.active,
  seo_title = EXCLUDED.seo_title,
  seo_description = EXCLUDED.seo_description,
  tags = EXCLUDED.tags,
  updated_at = now();

-- 4. Base Product Variants (18 Variants across 3 Products with UUID PK + Locked Business IDs)
INSERT INTO public.product_variants (
  id,
  variant_id,
  product_id,
  variant_key,
  sku,
  color_name,
  color_hex,
  color_code,
  size,
  stock,
  active
)
VALUES
  -- Product 1: Maharani Crimson Banarasi Silk Saree (2 Variants, Total Stock: 10)
  (
    '20000001-0000-0000-0000-000000000001',
    'Var_Silk_001_CrimsonRed_FS',
    '10000001-0000-0000-0000-000000000001',
    'ES-SAR-001-RED-FS',
    'ES-SAR-001',
    'Crimson Red',
    '#8B0000',
    'RED',
    'Free Size',
    6,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000002',
    'Var_Silk_001_RoyalEmerald_FS',
    '10000001-0000-0000-0000-000000000001',
    'ES-SAR-001-GRN-FS',
    'ES-SAR-001',
    'Royal Emerald',
    '#097969',
    'GRN',
    'Free Size',
    4,
    true
  ),

  -- Product 2: Gulmohar Chanderi Anarkali Kurti Set (10 Variants, Total Stock: 37)
  (
    '20000001-0000-0000-0000-000000000003',
    'Var_Anarkali_001_DustyRose_XS',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-ROSE-XS',
    'ES-KRT-002',
    'Dusty Rose',
    '#DCAE96',
    'ROSE',
    'XS',
    2,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000004',
    'Var_Anarkali_001_DustyRose_S',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-ROSE-S',
    'ES-KRT-002',
    'Dusty Rose',
    '#DCAE96',
    'ROSE',
    'S',
    5,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000005',
    'Var_Anarkali_001_DustyRose_M',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-ROSE-M',
    'ES-KRT-002',
    'Dusty Rose',
    '#DCAE96',
    'ROSE',
    'M',
    7,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000006',
    'Var_Anarkali_001_DustyRose_L',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-ROSE-L',
    'ES-KRT-002',
    'Dusty Rose',
    '#DCAE96',
    'ROSE',
    'L',
    4,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000007',
    'Var_Anarkali_001_DustyRose_XL',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-ROSE-XL',
    'ES-KRT-002',
    'Dusty Rose',
    '#DCAE96',
    'ROSE',
    'XL',
    2,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000008',
    'Var_Anarkali_001_IvoryPearl_XS',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-IVR-XS',
    'ES-KRT-002',
    'Ivory Pearl',
    '#FDFBF7',
    'IVR',
    'XS',
    3,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000009',
    'Var_Anarkali_001_IvoryPearl_S',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-IVR-S',
    'ES-KRT-002',
    'Ivory Pearl',
    '#FDFBF7',
    'IVR',
    'S',
    4,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000010',
    'Var_Anarkali_001_IvoryPearl_M',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-IVR-M',
    'ES-KRT-002',
    'Ivory Pearl',
    '#FDFBF7',
    'IVR',
    'M',
    6,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000011',
    'Var_Anarkali_001_IvoryPearl_L',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-IVR-L',
    'ES-KRT-002',
    'Ivory Pearl',
    '#FDFBF7',
    'IVR',
    'L',
    3,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000012',
    'Var_Anarkali_001_IvoryPearl_XL',
    '10000001-0000-0000-0000-000000000002',
    'ES-KRT-002-IVR-XL',
    'ES-KRT-002',
    'Ivory Pearl',
    '#FDFBF7',
    'IVR',
    'XL',
    1,
    true
  ),

  -- Product 3: Noor Draped Cape Evening Gown (6 Variants, Total Stock: 17)
  (
    '20000001-0000-0000-0000-000000000013',
    'Var_Gowns_001_MidnightNoir_S',
    '10000001-0000-0000-0000-000000000003',
    'ES-WST-003-BLK-S',
    'ES-WST-003',
    'Midnight Noir',
    '#1A1A1D',
    'BLK',
    'S',
    3,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000014',
    'Var_Gowns_001_MidnightNoir_M',
    '10000001-0000-0000-0000-000000000003',
    'ES-WST-003-BLK-M',
    'ES-WST-003',
    'Midnight Noir',
    '#1A1A1D',
    'BLK',
    'M',
    5,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000015',
    'Var_Gowns_001_MidnightNoir_L',
    '10000001-0000-0000-0000-000000000003',
    'ES-WST-003-BLK-L',
    'ES-WST-003',
    'Midnight Noir',
    '#1A1A1D',
    'BLK',
    'L',
    2,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000016',
    'Var_Gowns_001_ChampagneGold_S',
    '10000001-0000-0000-0000-000000000003',
    'ES-WST-003-GLD-S',
    'ES-WST-003',
    'Champagne Gold',
    '#E8D8B8',
    'GLD',
    'S',
    2,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000017',
    'Var_Gowns_001_ChampagneGold_M',
    '10000001-0000-0000-0000-000000000003',
    'ES-WST-003-GLD-M',
    'ES-WST-003',
    'Champagne Gold',
    '#E8D8B8',
    'GLD',
    'M',
    4,
    true
  ),
  (
    '20000001-0000-0000-0000-000000000018',
    'Var_Gowns_001_ChampagneGold_L',
    '10000001-0000-0000-0000-000000000003',
    'ES-WST-003-GLD-L',
    'ES-WST-003',
    'Champagne Gold',
    '#E8D8B8',
    'GLD',
    'L',
    1,
    true
  )
ON CONFLICT (variant_id) DO UPDATE SET
  stock = EXCLUDED.stock,
  variant_key = EXCLUDED.variant_key,
  sku = EXCLUDED.sku,
  color_name = EXCLUDED.color_name,
  color_hex = EXCLUDED.color_hex,
  color_code = EXCLUDED.color_code,
  size = EXCLUDED.size,
  active = EXCLUDED.active,
  updated_at = now();

-- 5. Base Product Images (8 Gallery Images across 3 Products with UUID PK + Locked Business IDs)
INSERT INTO public.product_images (
  id,
  image_id,
  product_id,
  url,
  alt_text,
  is_thumbnail,
  sort_order
)
VALUES
  -- Product 1 Images (3 images)
  (
    '30000001-0000-0000-0000-000000000001',
    'Img_Silk_001_01',
    '10000001-0000-0000-0000-000000000001',
    'assets/luxury-book/saree-01.jpg',
    'Maharani Crimson Banarasi Silk Saree Front Angle',
    true,
    1
  ),
  (
    '30000001-0000-0000-0000-000000000002',
    'Img_Silk_001_02',
    '10000001-0000-0000-0000-000000000001',
    'assets/luxury-book/saree-02.png',
    'Maharani Crimson Banarasi Silk Saree Pallu Weaving Detail',
    false,
    2
  ),
  (
    '30000001-0000-0000-0000-000000000003',
    'Img_Silk_001_03',
    '10000001-0000-0000-0000-000000000001',
    'assets/luxury-book/traditional-wear-01.jpg',
    'Maharani Crimson Banarasi Silk Saree Full Drape',
    false,
    3
  ),

  -- Product 2 Images (2 images)
  (
    '30000001-0000-0000-0000-000000000004',
    'Img_Anarkali_001_01',
    '10000001-0000-0000-0000-000000000002',
    'assets/luxury-book/traditional-wear-02.jpg',
    'Gulmohar Chanderi Anarkali Kurti Set Front View',
    true,
    1
  ),
  (
    '30000001-0000-0000-0000-000000000005',
    'Img_Anarkali_001_02',
    '10000001-0000-0000-0000-000000000002',
    'assets/luxury-book/collection-01.png',
    'Gulmohar Chanderi Anarkali Kurti Set Organza Dupatta Detail',
    false,
    2
  ),

  -- Product 3 Images (3 images)
  (
    '30000001-0000-0000-0000-000000000006',
    'Img_Gowns_001_01',
    '10000001-0000-0000-0000-000000000003',
    'assets/luxury-book/casual-wear-01.png',
    'Noor Draped Cape Evening Gown Editorial Front Angle',
    true,
    1
  ),
  (
    '30000001-0000-0000-0000-000000000007',
    'Img_Gowns_001_02',
    '10000001-0000-0000-0000-000000000003',
    'assets/luxury-book/casual-wear-02.png',
    'Noor Draped Cape Evening Gown Micro-Pleated Cape Detail',
    false,
    2
  ),
  (
    '30000001-0000-0000-0000-000000000008',
    'Img_Gowns_001_03',
    '10000001-0000-0000-0000-000000000003',
    'assets/luxury-book/casual-wear-03.png',
    'Noor Draped Cape Evening Gown Side Silhouette',
    false,
    3
  )
ON CONFLICT (image_id) DO UPDATE SET
  url = EXCLUDED.url,
  alt_text = EXCLUDED.alt_text,
  is_thumbnail = EXCLUDED.is_thumbnail,
  sort_order = EXCLUDED.sort_order;


-- ============================================================================
-- PART 2: PHASE 4.8 LAUNCH CONFIGURATION & INTEGRITY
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
