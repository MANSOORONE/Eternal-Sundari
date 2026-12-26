"""Offline unit tests. Run with python -m unittest discover -s tests -p test_phase1_offline.py."""
import unittest
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID

from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.checkout import QuoteRequest
from app.services.checkout import build_quote, QuoteRejected, QuoteUnavailable, shipping_amount
from app.services.inventory import load_variant_availability, InventoryUnavailableError

V = "00000000-0000-4000-8000-000000000001"
P = "00000000-0000-4000-8000-000000000002"
C = "00000000-0000-4000-8000-000000000003"


class Query:
    def __init__(self, db, table):
        self.db, self.table, self.filters, self.maximum = db, table, [], None
    def select(self, columns):
        self.db.calls.append((self.table, columns))
        return self
    def eq(self, key, value):
        self.filters.append(lambda row: row.get(key) == value)
        return self
    def in_(self, key, values):
        self.filters.append(lambda row: row.get(key) in values)
        return self
    def limit(self, count):
        self.maximum = count
        return self
    def execute(self):
        rows = [row.copy() for row in self.db.data[self.table] if all(f(row) for f in self.filters)]
        return SimpleNamespace(data=rows[:self.maximum])


class FakeDB:
    def __init__(self):
        self.calls = []
        self.data = {
            "shipping_settings": [dict(enabled=True, standard_fee="80", free_shipping_threshold="1499", cod_fee="50")],
            "serviceable_pincodes": [dict(pin="500001", state="Telangana", active=True, serviceable=True, cod_available=True, shipping_override=None)],
            "products": [dict(id=P, active=True, publication_status="published", category_id=C, subcategory_id=None, price="1499.00", currency="INR")],
            "product_variants": [dict(id=V, product_id=P, active=True, price_override=None, stock=999)],
            "categories": [dict(id=C, active=True, archived_at=None)],
            "inventory_items": [dict(variant_id=V, product_id=P, on_hand=6, reserved=2)],
            "product_promotions": [],
        }
    def table(self, name):
        return Query(self, name)


def quote(qty=1, method="online", pin="500001", items=None):
    return QuoteRequest(items=items if items is not None else [{"variant_id": V, "quantity": qty}], pin=pin, payment_method=method)


class Phase1OfflineTests(unittest.TestCase):
    def setUp(self):
        self.db = FakeDB()
    def test_flag_defaults_off(self):
        with patch.dict("os.environ", {}, clear=True):
            self.assertFalse(Settings(_env_file=None).PHASE1_SCHEMA_READY)
    def test_inventory_net_of_reservations_not_legacy(self):
        self.assertEqual(load_variant_availability(self.db, self.db.data["product_variants"]), {V: 4})
    def test_missing_stock_fails_closed(self):
        self.db.data["inventory_items"] = []
        with self.assertRaises(InventoryUnavailableError):
            load_variant_availability(self.db, self.db.data["product_variants"])
    def test_wrong_product_stock_rejected(self):
        self.db.data["inventory_items"][0]["product_id"] = C
        with self.assertRaises(InventoryUnavailableError):
            load_variant_availability(self.db, self.db.data["product_variants"])
    def test_invalid_balance_rejected(self):
        self.db.data["inventory_items"][0]["reserved"] = 7
        with self.assertRaises(InventoryUnavailableError):
            load_variant_availability(self.db, self.db.data["product_variants"])
    def test_quote_strict_boundary_and_cod(self):
        result = build_quote(self.db, quote(method="cod"))
        self.assertEqual((result.subtotal, result.shipping, result.cod_fee, result.grand_total),
                         (Decimal("1499"), Decimal("80"), Decimal("50"), Decimal("1629")))
        self.assertTrue(result.estimate_only)
        self.assertFalse(result.checkout_enabled)
        result = build_quote(self.db, quote(qty=2))
        self.assertEqual(result.shipping, Decimal("0"))
        self.assertEqual(result.grand_total, Decimal("2998"))
        self.assertEqual(shipping_amount(Decimal("1499.01"), Decimal("1499"), Decimal("80")), Decimal("0"))
    def test_variant_override_and_pin_fee(self):
        self.db.data["product_variants"][0]["price_override"] = "200.50"
        self.db.data["serviceable_pincodes"][0]["shipping_override"] = "90"
        self.assertEqual(build_quote(self.db, quote()).grand_total, Decimal("290.50"))
    def test_duplicate_quantities_merged_before_stock(self):
        duplicate = [{"variant_id": V, "quantity": 2}, {"variant_id": V, "quantity": 2}]
        result = build_quote(self.db, quote(items=duplicate))
        self.assertEqual(len(result.items), 1)
        self.assertEqual(result.items[0].quantity, 4)
        duplicate[1]["quantity"] = 3
        with self.assertRaises(QuoteRejected):
            build_quote(self.db, quote(items=duplicate))
    def test_disabled_shipping_rejected(self):
        self.db.data["shipping_settings"][0]["enabled"] = False
        with self.assertRaises(QuoteUnavailable):
            build_quote(self.db, quote())
    def test_unknown_pin_rejected(self):
        with self.assertRaises(QuoteRejected):
            build_quote(self.db, quote(pin="999999"))
    def test_cod_restricted(self):
        self.db.data["serviceable_pincodes"][0]["cod_available"] = False
        with self.assertRaises(QuoteRejected):
            build_quote(self.db, quote(method="cod"))
    def test_draft_product_rejected(self):
        self.db.data["products"][0]["publication_status"] = "draft"
        with self.assertRaises(QuoteRejected):
            build_quote(self.db, quote())
    def test_archived_category_rejected(self):
        self.db.data["categories"][0]["archived_at"] = "2026-12-01"
        with self.assertRaises(QuoteRejected):
            build_quote(self.db, quote())
    def test_promotion_not_silently_ignored(self):
        self.db.data["product_promotions"] = [dict(id=C, product_id=P, active=True)]
        with self.assertRaises(QuoteUnavailable):
            build_quote(self.db, quote())
    def test_untrusted_price_and_bad_quantity_rejected(self):
        for line in ({"variant_id": V, "quantity": 1, "price": "1"}, {"variant_id": V, "quantity": True}, {"variant_id": V, "quantity": 0}):
            with self.assertRaises(ValidationError):
                quote(items=[line])
    def test_quote_contains_no_inventory_quantity(self):
        result = build_quote(self.db, quote()).model_dump()
        self.assertNotIn("on_hand", str(result))
        self.assertNotIn("reserved", str(result))
        self.assertNotIn("stock", str(result))

class BoundaryTests(unittest.TestCase):
    """Import only the target module with an explicit DB stub, not the full server."""
    def test_catalog_switch_and_response_privacy(self):
        import importlib
        import sys
        from types import ModuleType
        db_stub = ModuleType("app.db.supabase")
        db_stub.get_supabase_client = lambda: None
        with patch.dict(sys.modules, {"app.db.supabase": db_stub}):
            catalog = importlib.import_module("app.services.catalog")
            row = dict(id=V, product_id=P, variant_id="Var_Test", color_name="Red",
                       color_hex="#aa0000", color_code="RED", size="FS", active=True,
                       stock=999, price_override="123.45")
            fake = FakeDB()
            fake.data["inventory_items"][0]["reserved"] = 6
            with patch.object(catalog.settings, "PHASE1_SCHEMA_READY", False):
                self.assertIsNone(catalog.CatalogService._inventory_availability(fake, [row]))
                self.assertTrue(catalog.CatalogService._public_variant(row).in_stock)
                self.assertEqual(fake.calls, [])
            with patch.object(catalog.settings, "PHASE1_SCHEMA_READY", True):
                availability = catalog.CatalogService._inventory_availability(fake, [row])
                response = catalog.CatalogService._public_variant(row, availability).model_dump()
                self.assertFalse(response["in_stock"])
                self.assertEqual(response["price_override"], 123.45)
                self.assertNotIn("stock", response)
                self.assertNotIn("sku", response)
                fake.data["inventory_items"] = []
                with self.assertRaises(catalog.CatalogUnavailableError):
                    catalog.CatalogService._inventory_availability(fake, [row])

    def test_disabled_quote_does_not_request_database(self):
        import importlib.util
        import sys
        from pathlib import Path
        from types import ModuleType
        from fastapi import HTTPException
        db_stub = ModuleType("app.db.supabase")
        def unexpected_db():
            self.fail("Disabled endpoint accessed DB")
        db_stub.get_supabase_client = unexpected_db
        spec = importlib.util.spec_from_file_location("checkout_route_for_offline_test", Path(__file__).parents[1] / "app/api/v1/checkout.py")
        route = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {"app.db.supabase": db_stub}):
            spec.loader.exec_module(route)
            with patch.object(route.settings, "PHASE1_SCHEMA_READY", False):
                with self.assertRaises(HTTPException) as ctx:
                    route.checkout_quote(quote())
                self.assertEqual(ctx.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
