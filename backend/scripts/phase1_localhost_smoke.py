"""Pre-launch smoke test against the existing migrated Eternal Sundari project.

Run from backend after starting Uvicorn and Vite:
    python scripts/phase1_localhost_smoke.py
    python scripts/phase1_localhost_smoke.py --login
Only read queries and an estimate-only quote are sent. Optional login creates an
Auth session for an existing verified customer; no tokens or personal data are printed.
This is an opening-balance check, not a general-purpose production inventory test.
"""
import argparse
import getpass
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

# The script uses the backend's existing .env, not a copied credential file.
BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

import httpx
from app.core.config import settings
from app.db.supabase import get_supabase_client

PROJECT = "seggqzuaqkxuuljdcwzd.supabase.co"
API = "http://127.0.0.1:8000"
FRONTEND = "http://localhost:5173"
PREFIX = "/api/v1"
GATES = (
    "PHASE1_COMMERCE_RPC_READY", "PHASE1_AUTH_PROVIDERS_READY",
    "PHASE1_ADMIN_READY", "PHASE1_ORDER_RPC_READY", "PHASE1_PAYMENT_TEST_READY",
)


class SmokeFailure(Exception):
    pass


def require(condition, message):
    if not condition:
        raise SmokeFailure(message)


def passed(message):
    print(f"PASS  {message}", flush=True)


def configuration():
    require(Path.cwd() == BACKEND, "Run this script from the backend directory.")
    require(settings.ENVIRONMENT.lower() in ("development", "test"),
            "Use a local development/test environment.")
    require(settings.PHASE1_SCHEMA_READY, "Set PHASE1_SCHEMA_READY=True in backend/.env.")
    enabled = [flag for flag in GATES if getattr(settings, flag)]
    require(not enabled, "These flags must remain False: " + ", ".join(enabled))
    url = urlsplit(settings.SUPABASE_URL)
    require(url.scheme == "https" and url.hostname == PROJECT
            and not url.username and not url.password and not url.port
            and url.path in ("", "/") and not url.query and not url.fragment,
            "SUPABASE_URL must point to the approved Eternal Sundari project.")
    require(settings.is_supabase_configured and bool(settings.SUPABASE_ANON_KEY.strip()),
            "Complete backend/.env locally with existing Supabase configuration.")
    # Check the values Vite loads in development, without printing the file.
    from dotenv import dotenv_values
    import os
    root = BACKEND.parent / "frontend"
    values = {}
    for filename in (".env", ".env.local", ".env.development", ".env.development.local"):
        values.update(dotenv_values(root / filename))
    for flag in ("VITE_PHASE1_COMMERCE_ENABLED", "VITE_PHASE1_AUTH_ENABLED",
                 "VITE_PHASE1_ORDERS_ENABLED"):
        require(str(os.environ.get(flag, values.get(flag, "false"))).lower() != "true",
                f"Keep {flag}=false in frontend development.")
    passed("Local schema-ready configuration; commerce, admin, auth providers and order/payment gates off")


def rows(db, name, fields):
    try:
        return db.table(name).select(fields).execute().data or []
    except Exception:
        raise SmokeFailure(f"Read failed for {name}; check backend configuration and Supabase access.") from None


def opening_inventory(db):
    items = rows(db, "inventory_items", "variant_id,product_id,sku,on_hand,reserved")
    variants = rows(db, "product_variants", "id,product_id,sku,stock,active")
    products = rows(db, "products", "id,sku,slug,active,publication_status,category_id,subcategory_id")
    categories = rows(db, "categories", "id,active,archived_at")
    shipping = rows(db, "shipping_settings", "enabled")
    taxes = rows(db, "tax_rates", "active")
    require(not any(r["enabled"] for r in shipping) and not any(r["active"] for r in taxes),
            "Shipping or tax configuration has been activated; this pre-launch check no longer applies.")
    require(len(products) == 3 and len(variants) == len(items) == 18,
            "Opening catalogue counts differ from the approved 3 products / 18 variants.")
    require(sum(i["on_hand"] for i in items) == 64 and sum(i["reserved"] for i in items) == 0,
            "Opening inventory total or reservation count has changed.")
    lookup = {i["variant_id"]: i for i in items}
    require(len(lookup) == 18, "Duplicate inventory variant IDs.")
    for v in variants:
        i = lookup.get(v["id"])
        require(i and i["product_id"] == v["product_id"] and i["sku"] == v["sku"]
                and i["on_hand"] == v["stock"] and i["reserved"] == 0
                and re.fullmatch(r"ES-[A-Z0-9]+-[0-9]{4}-[A-Z0-9]+-[A-Z0-9]+", v["sku"]),
                "An approved variant identity or opening balance is inconsistent.")
    visible = {c["id"] for c in categories if c["active"] and c["archived_at"] is None}
    published = [p for p in products if p["active"] and p["publication_status"] == "published"
                 and p["category_id"] in visible
                 and (not p["subcategory_id"] or p["subcategory_id"] in visible)]
    require(len(published) == 1 and published[0]["sku"] == "ES-SAR-0001",
            "Expected only the launch saree to be published.")
    passed("Live database: 3 products, 18 mapped variants, 64 units, 0 reservations; shipping/tax disabled")
    return published[0], {v["id"]: lookup[v["id"]] for v in variants
                          if v["product_id"] == published[0]["id"] and v["active"]}


def request(client, method, path, expected, **kwargs):
    try:
        response = client.request(method, API + PREFIX + path, **kwargs)
    except httpx.HTTPError:
        raise SmokeFailure(f"{method} {path}: cannot reach localhost backend.") from None
    require(response.status_code == expected,
            f"{method} {path}: got HTTP {response.status_code}, expected {expected}.")
    try:
        return response.json()
    except ValueError:
        raise SmokeFailure(f"{method} {path}: invalid JSON response.") from None


def public_checks(client, product, expected_variants):
    require(request(client, "GET", "/health", 200).get("status") == "ok", "Health response is invalid.")
    cats = request(client, "GET", "/categories", 200)
    require(isinstance(cats, list) and len(cats) > 0, "Public categories are empty.")
    result = request(client, "GET", "/products", 200)
    require(isinstance(result, list) and len(result) == 1 and result[0]["id"] == product["id"],
            "Catalogue must show only the published product.")
    filtered = request(client, "GET", "/products?category=sarees&sort=featured", 200)
    require(len(filtered) == 1 and filtered[0]["id"] == product["id"], "Saree category filter failed.")
    detail = request(client, "GET", "/products/" + product["slug"], 200)
    require(detail["id"] == product["id"] and detail["sku"] == "ES-SAR-0001",
            "Product detail identity mismatch.")
    actual = {v["id"]: v for v in detail["variants"]}
    require(set(actual) == set(expected_variants), "Product detail returned incorrect variants.")
    for vid, v in actual.items():
        i = expected_variants[vid]
        require(v["in_stock"] == (i["on_hand"] - i["reserved"] > 0),
                "Variant availability mismatches authoritative inventory.")
        require(not ({"stock", "on_hand", "reserved"} & set(v)), "Raw inventory exposed publicly.")
    require(len(detail["gallery_images"]) > 0, "Product gallery is empty.")
    endpoint_variants = request(client, "GET", "/products/" + product["slug"] + "/variants", 200)
    require({v["id"] for v in endpoint_variants} == set(actual), "Variant endpoint mismatch.")
    request(client, "GET", "/products/phase1-smoke-nonexistent", 404)
    passed("Health, categories, filters, published product, SKU, variants, gallery, availability and 404")
    for path in ("/auth/me", "/customer/profile", "/customer/addresses"):
        request(client, "GET", path, 401)
    for path in ("/commerce", "/orders", "/admin/me"):
        request(client, "GET", path, 503)
    quote = {"items": [{"variant_id": next(iter(actual)), "quantity": 1}],
             "pin": "500001", "payment_method": "online"}
    error = request(client, "POST", "/checkout/quote", 503, json=quote)
    require(error.get("detail") == "Shipping is not configured for checkout estimates.",
            "Unexpected quote gate; confirm the server was restarted with PHASE1_SCHEMA_READY=True.")
    passed("Unauthenticated resources blocked; commerce/orders/admin off; quote fails closed without shipping")


def customer_checks(client):
    # Use an existing, verified customer who already has a profile; never sign up here.
    email = input("Existing verified customer email: ").strip()
    require(bool(email), "An existing test customer is required.")
    password = getpass.getpass("Password (not echoed): ")
    try:
        login = request(client, "POST", "/auth/login", 200, json={"email": email, "password": password})
    finally:
        del password
    token = login.get("access_token")
    user = login.get("user") or {}
    require(token and user.get("role") == "customer" and user.get("customer_id"),
            "Existing customer login did not return a valid customer session.")
    headers = {"Authorization": "Bearer " + token}
    for path in ("/auth/me", "/customer/profile"):
        data = request(client, "GET", path, 200, headers=headers)
        require(data.get("id") == user["id"] and data.get("customer_id") == user["customer_id"],
                "Authenticated profile does not match logged-in customer.")
    addresses = request(client, "GET", "/customer/addresses", 200, headers=headers)
    require(isinstance(addresses, list), "Saved addresses response is not a list.")
    request(client, "GET", "/admin/me", 503, headers=headers)
    passed("Existing verified customer login, own profile/addresses, no admin access; no PII printed")


def frontend_checks(client):
    for path in ("/", "/collections", "/account", "/checkout", "/auth-confirm.html"):
        response = client.get(FRONTEND + path)
        require(response.status_code == 200 and "html" in response.headers.get("content-type", ""),
                f"Frontend {path}: expected HTML 200, got {response.status_code}.")
    passed("Vite serves homepage, collections, account, checkout and confirmation page (HTML only)")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--login", action="store_true", help="Prompt locally for an existing verified customer's login.")
    args = parser.parse_args()
    try:
        configuration()
        db = get_supabase_client()
        require(db is not None, "Backend Supabase client could not be initialized.")
        product, variants = opening_inventory(db)
        with httpx.Client(timeout=20, follow_redirects=False, trust_env=False) as client:
            public_checks(client, product, variants)
            frontend_checks(client)
            if args.login:
                customer_checks(client)
            else:
                print("SKIP  Existing customer login (use --login to include it)")
        print("PASS  Pre-launch smoke checks completed. Manual browser/cart and write workflows remain separate.")
        return 0
    except SmokeFailure as exc:
        print(f"FAIL  {exc}", file=sys.stderr)
    except Exception as exc:
        # Do not print raw response bodies, credentials, or sensitive error text.
        print(f"FAIL  Unexpected {type(exc).__name__}; inspect local server logs without sharing secrets.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
