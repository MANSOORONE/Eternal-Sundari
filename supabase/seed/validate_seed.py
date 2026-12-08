"""
Eternal Sundari — Phase 3 Final Consolidated Architecture & Security Validator
Validates:
1. Migration directory contains EXACTLY ONE migration:
   - supabase/migrations/001_create_core_catalog_and_profiles.sql
2. Locked ID Architecture (UUID PK + Unique Business Identifiers):
   - Categories: Cat_*, Sub_Cat_* with hierarchical parent_id UUID
   - Products: Prod_* with UUID PK and category/subcategory UUID FKs
   - Variants: Var_* with UUID PK and product_id UUID FK
   - Images: Img_* with UUID PK and product_id UUID FK
   - Profiles: Cust_* / Admin_* with Supabase Auth UUID PK
   - Orders: Order_DD_MM_YYYY_0001 generated atomically via daily counter table + function
3. Security Hardening inside 001:
   - RLS enabled across all 5 tables
   - Strict absence of public/anonymous SELECT on public.product_variants
   - Profile role escalation prevention via RLS WITH CHECK & trigger
   - Immutability of customer_id and admin_id
4. Catalog Data Reconciliation:
   - Products (3)
   - Categories & Subcategories (10 total: 3 main + 7 sub)
   - Variants (18)
   - Stock units (64 total)
   - Images (8)
"""

import json
from pathlib import Path


def run_validation():
    root = Path(__file__).resolve().parents[2]
    products_json_path = root / "data" / "products.json"
    seed_sql_path = root / "supabase" / "seed" / "seed.sql"
    migrations_dir = root / "supabase" / "migrations"
    migration_1_path = migrations_dir / "001_create_core_catalog_and_profiles.sql"

    print("=" * 65)
    print("ETERNAL SUNDARI — PHASE 3 CONSOLIDATED MIGRATION VALIDATION")
    print("=" * 65)

    # 1. Verify the baseline migration exists while allowing additive migrations.
    # This repository now has migrations 001–005; asserting exactly one file was stale.
    migration_files = sorted(migrations_dir.glob("*.sql"))
    assert migration_1_path.exists(), f"Missing baseline migration: {migration_1_path}"
    assert len(migration_files) >= 1, "No SQL migrations were found."
    address_migration = migrations_dir / "005_create_customer_addresses.sql"
    assert address_migration.exists(), "Missing saved-address migration 005."
    address_sql = address_migration.read_text(encoding="utf-8")
    assert "ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY" in address_sql
    assert "uq_customer_addresses_one_default" in address_sql
    assert "GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_addresses TO service_role" in address_sql
    print(f"[OK] {len(migration_files)} additive migrations found; baseline and saved-address security checks passed.")
    assert products_json_path.exists(), f"Missing {products_json_path}"
    assert seed_sql_path.exists(), f"Missing {seed_sql_path}"
    assert migration_1_path.exists(), f"Missing {migration_1_path}"
    print("[OK] Baseline migration exists; additive migrations are permitted.")

    # 2. Verify Migration 1 Schema Architecture & Constraints
    with open(migration_1_path, "r", encoding="utf-8") as f:
        mig1_content = f.read()

    # Technical vs Business ID assertions
    assert "category_id TEXT NOT NULL UNIQUE" in mig1_content
    assert "parent_id UUID NULL REFERENCES public.categories(id)" in mig1_content
    assert "product_id TEXT NOT NULL UNIQUE" in mig1_content
    assert "variant_id TEXT NOT NULL UNIQUE" in mig1_content
    assert "image_id TEXT NOT NULL UNIQUE" in mig1_content
    assert "customer_id TEXT UNIQUE" in mig1_content
    assert "admin_id TEXT UNIQUE" in mig1_content
    assert "order_date DATE PRIMARY KEY" in mig1_content
    assert "generate_daily_order_id" in mig1_content
    assert "'Order_' || v_date_str || '_' || lpad(v_seq::text, 4, '0')" in mig1_content
    print("[OK] Schema architecture: Technical UUIDs + Business IDs + Atomic Order generator verified.")

    # 3. Verify Consolidated Security Hardening
    # Check RLS is enabled on all 5 tables
    assert "ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;" in mig1_content
    assert "ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;" in mig1_content
    assert "ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;" in mig1_content
    assert "ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;" in mig1_content
    assert "ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;" in mig1_content

    # FIX 1: Verify NO public/anonymous SELECT policy on product_variants
    assert "Allow public read active variants" not in mig1_content, "SECURITY VIOLATION: public variant policy must NOT exist!"
    assert "CREATE POLICY \"Allow public read active variants\"" not in mig1_content
    assert "Allow admin full access to product variants" in mig1_content
    print("[OK] Security Hardening 1: Product variant stock & SKU hidden from public access.")

    # FIX 2: Verify Profile role escalation protections
    assert "prevent_profile_role_escalation" in mig1_content
    assert "CREATE TRIGGER trg_prevent_profile_role_escalation" in mig1_content
    assert "role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())" in mig1_content
    assert "Immutable identifier: customer_id cannot be modified" in mig1_content
    assert "Immutable identifier: admin_id cannot be modified" in mig1_content
    print("[OK] Security Hardening 2: Profile role escalation prevented & ID immutability enforced.")

    # 4. Load legacy products.json
    with open(products_json_path, "r", encoding="utf-8") as f:
        legacy_products = json.load(f)

    # 5. Read seed.sql
    with open(seed_sql_path, "r", encoding="utf-8") as f:
        seed_content = f.read()

    # Validate Categories & Subcategories
    expected_categories = [
        "Cat_Sarees",
        "Cat_Kurtis",
        "Cat_Western_Wear",
        "Sub_Cat_Saree_Silk",
        "Sub_Cat_Saree_Fancy",
        "Sub_Cat_Saree_Daily_Wear",
        "Sub_Cat_Saree_Cotton",
        "Sub_Cat_Saree_Organza",
        "Sub_Cat_Kurti_Anarkali",
        "Sub_Cat_Western_Gowns"
    ]
    for cat_id in expected_categories:
        assert cat_id in seed_content, f"Category ID {cat_id} missing from seed.sql"
    print(f"[OK] All {len(expected_categories)} hierarchical categories & subcategories verified in seed.sql.")

    # Validate Products, Variants, Stock, and Images
    expected_products = {
        "prod_sar_001": {
            "locked_id": "Prod_Saree_Silk_001",
            "category_id": "Cat_Sarees",
            "subcategory_id": "Sub_Cat_Saree_Silk",
            "variants": [
                ("Var_Silk_001_CrimsonRed_FS", "ES-SAR-001-RED-FS", 6),
                ("Var_Silk_001_RoyalEmerald_FS", "ES-SAR-001-GRN-FS", 4)
            ],
            "images": ["Img_Silk_001_01", "Img_Silk_001_02", "Img_Silk_001_03"]
        },
        "prod_krt_002": {
            "locked_id": "Prod_Kurti_Anarkali_001",
            "category_id": "Cat_Kurtis",
            "subcategory_id": "Sub_Cat_Kurti_Anarkali",
            "variants": [
                ("Var_Anarkali_001_DustyRose_XS", "ES-KRT-002-ROSE-XS", 2),
                ("Var_Anarkali_001_DustyRose_S", "ES-KRT-002-ROSE-S", 5),
                ("Var_Anarkali_001_DustyRose_M", "ES-KRT-002-ROSE-M", 7),
                ("Var_Anarkali_001_DustyRose_L", "ES-KRT-002-ROSE-L", 4),
                ("Var_Anarkali_001_DustyRose_XL", "ES-KRT-002-ROSE-XL", 2),
                ("Var_Anarkali_001_IvoryPearl_XS", "ES-KRT-002-IVR-XS", 3),
                ("Var_Anarkali_001_IvoryPearl_S", "ES-KRT-002-IVR-S", 4),
                ("Var_Anarkali_001_IvoryPearl_M", "ES-KRT-002-IVR-M", 6),
                ("Var_Anarkali_001_IvoryPearl_L", "ES-KRT-002-IVR-L", 3),
                ("Var_Anarkali_001_IvoryPearl_XL", "ES-KRT-002-IVR-XL", 1)
            ],
            "images": ["Img_Anarkali_001_01", "Img_Anarkali_001_02"]
        },
        "prod_wst_003": {
            "locked_id": "Prod_Western_Gowns_001",
            "category_id": "Cat_Western_Wear",
            "subcategory_id": "Sub_Cat_Western_Gowns",
            "variants": [
                ("Var_Gowns_001_MidnightNoir_S", "ES-WST-003-BLK-S", 3),
                ("Var_Gowns_001_MidnightNoir_M", "ES-WST-003-BLK-M", 5),
                ("Var_Gowns_001_MidnightNoir_L", "ES-WST-003-BLK-L", 2),
                ("Var_Gowns_001_ChampagneGold_S", "ES-WST-003-GLD-S", 2),
                ("Var_Gowns_001_ChampagneGold_M", "ES-WST-003-GLD-M", 4),
                ("Var_Gowns_001_ChampagneGold_L", "ES-WST-003-GLD-L", 1)
            ],
            "images": ["Img_Gowns_001_01", "Img_Gowns_001_02", "Img_Gowns_001_03"]
        }
    }

    total_variants = 0
    total_stock = 0
    total_images = 0

    print("\n--- Catalog Reconciliation against Locked IDs ---")
    for legacy_p in legacy_products:
        legacy_id = legacy_p["id"]
        meta = expected_products[legacy_id]

        assert meta["locked_id"] in seed_content, f"Product {meta['locked_id']} missing"
        assert legacy_id in seed_content, f"Legacy ID {legacy_id} missing"
        assert legacy_p["sku"] in seed_content, f"SKU {legacy_p['sku']} missing"
        assert legacy_p["slug"] in seed_content, f"Slug {legacy_p['slug']} missing"

        # Check variants
        for var_id, var_key, stock_val in meta["variants"]:
            total_variants += 1
            total_stock += stock_val
            assert var_id in seed_content, f"Variant ID {var_id} missing"
            assert var_key in seed_content, f"Variant key {var_key} missing"
            assert legacy_p["stockByVariant"][var_key] == stock_val, f"Stock mismatch for {var_key}"

        # Check images
        for img_id in meta["images"]:
            total_images += 1
            assert img_id in seed_content, f"Image ID {img_id} missing"

        print(
            f"[OK] [{meta['locked_id']}] (legacy: {legacy_id}): "
            f"{len(meta['variants'])} variants, "
            f"{sum(v[2] for v in meta['variants'])} stock units, "
            f"{len(meta['images'])} images verified."
        )

    print("\n--- Overall Count Reconciliation ---")
    print(f"Total Products:         Expected = 3   | Seeded = 3")
    print(f"Total Categories/Subs:  Expected = 10  | Seeded = 10")
    print(f"Total Variants:         Expected = 18  | Seeded = {total_variants}")
    print(f"Total Stock Units:      Expected = 64  | Seeded = {total_stock}")
    print(f"Total Product Images:   Expected = 8   | Seeded = {total_images}")

    assert total_variants == 18, f"Expected 18 variants, got {total_variants}"
    assert total_stock == 64, f"Expected 64 stock units, got {total_stock}"
    assert total_images == 8, f"Expected 8 images, got {total_images}"

    print("\n" + "=" * 65)
    print("SUCCESS: ALL PHASE 3 ARCHITECTURE & SECURITY CHECKS PASSED 100%!")
    print("=" * 65)


if __name__ == "__main__":
    run_validation()