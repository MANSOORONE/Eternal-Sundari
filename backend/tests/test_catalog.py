"""Phase 4.8 catalog integration tests.

Catalog tests require configured Supabase credentials because Supabase is now the
single runtime source of truth. In local environments without credentials, the
integration subset is skipped rather than silently switching to local JSON.
"""

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app

client = TestClient(app)
CATALOG_READY = settings.is_supabase_configured
catalog_required = pytest.mark.skipif(
    not CATALOG_READY,
    reason="Supabase catalog integration requires SUPABASE_URL and SUPABASE_SECRET_KEY",
)


def test_health():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_configuration():
    response = client.options(
        "/api/v1/products",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


@catalog_required
def test_launch_categories_are_saree_only():
    response = client.get("/api/v1/categories")
    assert response.status_code == 200
    categories = response.json()

    assert [category["category_id"] for category in categories] == ["Cat_Sarees"]
    sarees = categories[0]
    assert [child["category_id"] for child in sarees["subcategories"]] == [
        "Sub_Cat_Saree_Regular",
        "Sub_Cat_Saree_Fancy",
        "Sub_Cat_Saree_Pattu",
        "Sub_Cat_Saree_Tissue",
        "Sub_Cat_Saree_Organza",
        "Sub_Cat_Saree_Banarasi",
    ]


@catalog_required
def test_launch_products_are_saree_only():
    response = client.get("/api/v1/products")
    assert response.status_code == 200
    products = response.json()
    assert products
    assert all(product["category"] == "Sarees" for product in products)

    non_saree = client.get("/api/v1/products?category=kurtis")
    assert non_saree.status_code == 200
    assert non_saree.json() == []


@catalog_required
def test_saree_subcategory_filter_is_server_side():
    response = client.get(
        "/api/v1/products?category=sarees&subcategory=banarasi-sarees"
    )
    assert response.status_code == 200
    products = response.json()
    assert all(product["subcategory"] == "Banarasi Sarees" for product in products)


@catalog_required
def test_product_lookup_is_strict_and_does_not_fallback():
    response = client.get("/api/v1/products/does-not-exist")
    assert response.status_code == 404


@catalog_required
def test_public_variants_hide_raw_inventory_and_sku():
    products = client.get("/api/v1/products?category=sarees").json()
    assert products

    product_id = products[0]["product_id"]
    response = client.get(f"/api/v1/products/{product_id}/variants")
    assert response.status_code == 200

    for variant in response.json():
        assert "stock" not in variant
        assert "sku" not in variant
        assert "variant_key" not in variant
        assert isinstance(variant["in_stock"], bool)


@catalog_required
def test_product_detail_uses_database_catalog():
    products = client.get("/api/v1/products?category=sarees").json()
    product_id = products[0]["product_id"]

    response = client.get(f"/api/v1/products/{product_id}")
    assert response.status_code == 200
    product = response.json()
    assert product["product_id"] == product_id
    assert "stockByVariant" not in product
    assert "stock" not in product


def test_missing_supabase_never_uses_local_catalog():
    if CATALOG_READY:
        pytest.skip("Supabase is configured; local fallback guard is not applicable")

    response = client.get("/api/v1/products")
    assert response.status_code == 503
