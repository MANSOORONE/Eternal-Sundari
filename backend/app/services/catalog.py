"""
Eternal Sundari — Catalog Service

Phase 4.8 rule:
    Supabase is the single runtime source of truth for the public catalog.

No products.json fallback and no in-code catalog mirror are used at runtime.
Raw variant stock remains server-side; public responses expose only `in_stock`.
"""
from uuid import UUID
import logging
from typing import Any, Dict, List, Optional, Tuple

from app.db.supabase import get_supabase_client
from app.core.config import settings
from app.services.inventory import load_variant_availability, InventoryUnavailableError
from app.schemas.catalog import (
    CategoryResponse,
    ProductColor,
    ProductDetailResponse,
    ProductImageResponse,
    ProductSummaryResponse,
    ProductVariantPublic,
)

logger = logging.getLogger("eternal_sundari.services.catalog")


class CatalogUnavailableError(RuntimeError):
    """Raised when the authoritative Supabase catalog cannot be reached/configured."""


class CatalogService:
    def _client(self):
        client = get_supabase_client()
        if client is None:
            raise CatalogUnavailableError(
                "Authoritative catalog is unavailable. Configure Supabase before starting the storefront."
            )
        return client

    @staticmethod
    def _inventory_availability(client, variants):
        if not settings.PHASE1_SCHEMA_READY:
            return None  # Pre-migration compatibility, never a post-cutover fallback.
        try:
            return load_variant_availability(client, variants)
        except InventoryUnavailableError:
            raise CatalogUnavailableError("Authoritative inventory is unavailable") from None

    @staticmethod
    def _category_response(row: Dict[str, Any], children: List[CategoryResponse]) -> CategoryResponse:
        return CategoryResponse(
            id=str(row["id"]),
            category_id=row["category_id"],
            name=row["name"],
            slug=row["slug"],
            parent_id=str(row["parent_id"]) if row.get("parent_id") else None,
            description=row.get("description"),
            image_url=row.get("image_url"),
            sort_order=row.get("sort_order", 0),
            active=row.get("active", True),
            subcategories=children,
        )

    async def _load_active_categories(self) -> List[Dict[str, Any]]:
        client = self._client()
        response = (
            client.table("categories")
            .select("*")
            .eq("active", True)
            .order("sort_order")
            .execute()
        )
        rows = response.data or []
        if settings.PHASE1_SCHEMA_READY:
            rows = [row for row in rows if row.get("archived_at") is None]
        return rows

    @staticmethod
    def _resolve_category(
        categories: List[Dict[str, Any]],
        identifier: Optional[str],
        parent_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        if not identifier:
            return None

        needle = identifier.strip().lower()
        for category in categories:
            if parent_id and str(category.get("parent_id")) != str(parent_id):
                continue
            candidates = (
                category.get("category_id"),
                category.get("slug"),
                category.get("name"),
                str(category.get("id")),
            )
            if any(str(value).lower() == needle for value in candidates if value is not None):
                return category
        return None

    @staticmethod
    def _build_category_tree(rows: List[Dict[str, Any]]) -> List[CategoryResponse]:
        children_by_parent: Dict[str, List[Dict[str, Any]]] = {}
        parents: List[Dict[str, Any]] = []

        for row in rows:
            parent_id = row.get("parent_id")
            if parent_id:
                children_by_parent.setdefault(str(parent_id), []).append(row)
            else:
                parents.append(row)

        results: List[CategoryResponse] = []
        for parent in parents:
            children = [
                CatalogService._category_response(child, [])
                for child in sorted(
                    children_by_parent.get(str(parent["id"]), []),
                    key=lambda item: item.get("sort_order", 0),
                )
            ]
            results.append(CatalogService._category_response(parent, children))

        return sorted(results, key=lambda item: item.sort_order)

    async def get_categories(self) -> List[CategoryResponse]:
        rows = await self._load_active_categories()
        return self._build_category_tree(rows)

    @staticmethod
    def _public_variant(row: Dict[str, Any], availability: Optional[Dict[str, int]] = None) -> ProductVariantPublic:
        return ProductVariantPublic(
            id=str(row["id"]),
            variant_id=row["variant_id"],
            product_id=str(row["product_id"]),
            color_name=row["color_name"],
            color_hex=row["color_hex"],
            color_code=row["color_code"],
            size=row["size"],
            in_stock=(availability[str(row["id"])] if availability is not None else int(row.get("stock", 0))) > 0,
            price_override=row.get("price_override") if availability is not None else None,
            active=row.get("active", True),
        )

    @staticmethod
    def _product_media(
        product_id: str,
        image_rows: List[Dict[str, Any]],
    ) -> Tuple[List[str], Optional[str], List[ProductImageResponse]]:
        ordered = sorted(image_rows, key=lambda row: row.get("sort_order", 0))
        gallery = [
            ProductImageResponse(
                id=str(row["id"]),
                image_id=row["image_id"],
                product_id=product_id,
                url=row["url"],
                alt_text=row.get("alt_text"),
                is_thumbnail=row.get("is_thumbnail", False),
                sort_order=row.get("sort_order", 0),
            )
            for row in ordered
        ]
        images = [row.url for row in gallery]
        thumbnail = next((row.url for row in gallery if row.is_thumbnail), None)
        return images, thumbnail, gallery

    @staticmethod
    def _build_product(
        row: Dict[str, Any],
        category: Dict[str, Any],
        subcategory: Optional[Dict[str, Any]],
        variants: List[Dict[str, Any]],
        images: List[Dict[str, Any]],
        detail: bool = False,
        availability: Optional[Dict[str, int]] = None,
    ) -> ProductSummaryResponse:
        product_uuid = str(row["id"])
        public_variants = [CatalogService._public_variant(v, availability) for v in variants]
        colors: List[ProductColor] = []
        seen_colors = set()
        sizes: List[str] = []
        seen_sizes = set()

        for variant in variants:
            color_key = variant["color_code"]
            if color_key not in seen_colors:
                colors.append(
                    ProductColor(
                        name=variant["color_name"],
                        hex=variant["color_hex"],
                        code=variant["color_code"],
                    )
                )
                seen_colors.add(color_key)
            if variant["size"] not in seen_sizes:
                sizes.append(variant["size"])
                seen_sizes.add(variant["size"])

        image_urls, thumbnail, gallery = CatalogService._product_media(product_uuid, images)
        in_stock = any(v.in_stock for v in public_variants)

        summary_kwargs = dict(
            id=product_uuid,
            product_id=row["product_id"],
            legacy_id=row.get("legacy_id"),
            sku=row["sku"],
            name=row["name"],
            slug=row["slug"],
            category_id=str(row["category_id"]),
            subcategory_id=str(row["subcategory_id"]) if row.get("subcategory_id") else None,
            category=category["name"],
            subcategory=(subcategory or {}).get("name") or row.get("subcategory"),
            brand=row.get("brand", "Eternal Sundari"),
            price=float(row["price"]),
            compare_price=float(row["compare_price"]) if row.get("compare_price") is not None else None,
            discount_percentage=row.get("discount_percentage", 0),
            currency=row.get("currency", "INR"),
            thumbnail=thumbnail,
            images=image_urls,
            colors=colors,
            sizes=sizes,
            featured=row.get("featured", False),
            bestseller=row.get("bestseller", False),
            new_arrival=row.get("new_arrival", False),
            active=row.get("active", True),
            in_stock=in_stock,
        )

        if not detail:
            return ProductSummaryResponse(**summary_kwargs)

        return ProductDetailResponse(
            **summary_kwargs,
            description=row.get("description"),
            short_description=row.get("short_description"),
            fabric=row.get("fabric"),
            occasion=row.get("occasion"),
            care_instructions=row.get("care_instructions"),
            tags=row.get("tags") or [],
            seo_title=row.get("seo_title"),
            seo_description=row.get("seo_description"),
            variants=public_variants,
            gallery_images=gallery,
        )

    async def get_products(
        self,
        category: Optional[str] = None,
        subcategory: Optional[str] = None,
        featured: Optional[bool] = None,
        bestseller: Optional[bool] = None,
        new_arrival: Optional[bool] = None,
        sort: str = "featured",
    ) -> List[ProductSummaryResponse]:
        client = self._client()
        categories = await self._load_active_categories()
        category_map = {str(row["id"]): row for row in categories}

        category_row = self._resolve_category(categories, category)
        if category and category_row is None:
            return []

        subcategory_row = self._resolve_category(
            categories,
            subcategory,
            parent_id=str(category_row["id"]) if category_row else None,
        )
        if subcategory and subcategory_row is None and category_row is None:
            subcategory_row = self._resolve_category(categories, subcategory)
            if subcategory_row:
                category_row = self._resolve_category(
                    categories,
                    str(subcategory_row.get("parent_id")),
                )
        if subcategory and subcategory_row is None:
            return []

        query = client.table("products").select("*").eq("active", True)
        if settings.PHASE1_SCHEMA_READY:
            query = query.eq("publication_status", "published")
        if category_row:
            query = query.eq("category_id", category_row["id"])
        if subcategory_row:
            query = query.eq("subcategory_id", subcategory_row["id"])
        if featured is not None:
            query = query.eq("featured", featured)
        if bestseller is not None:
            query = query.eq("bestseller", bestseller)
        if new_arrival is not None:
            query = query.eq("new_arrival", new_arrival)

        sort_map = {
            "price-asc": ("price", False),
            "price-desc": ("price", True),
            "newest": ("created_at", True),
            "bestseller": ("bestseller", True),
            "featured": ("featured", True),
        }
        sort_column, descending = sort_map.get(sort, sort_map["featured"])
        response = query.order(sort_column, desc=descending).execute()
        product_rows = response.data or []

        if not product_rows:
            return []

        product_ids = [row["id"] for row in product_rows]
        variants_response = (
            client.table("product_variants")
            .select("*")
            .in_("product_id", product_ids)
            .eq("active", True)
            .execute()
        )
        images_response = (
            client.table("product_images")
            .select("*")
            .in_("product_id", product_ids)
            .order("sort_order")
            .execute()
        )

        availability = self._inventory_availability(client, variants_response.data or [])
        variants_by_product: Dict[str, List[Dict[str, Any]]] = {}
        for variant in variants_response.data or []:
            variants_by_product.setdefault(str(variant["product_id"]), []).append(variant)

        images_by_product: Dict[str, List[Dict[str, Any]]] = {}
        for image in images_response.data or []:
            images_by_product.setdefault(str(image["product_id"]), []).append(image)

        results = []
        for row in product_rows:
            category_obj = category_map.get(str(row["category_id"]))
            if not category_obj or not category_obj.get("active"):
                continue
            subcategory_obj = category_map.get(str(row["subcategory_id"])) if row.get("subcategory_id") else None
            if row.get("subcategory_id") and (not subcategory_obj or not subcategory_obj.get("active")):
                continue
            results.append(
                self._build_product(
                    row,
                    category_obj,
                    subcategory_obj,
                    variants_by_product.get(str(row["id"]), []),
                    images_by_product.get(str(row["id"]), []),
                    availability=availability,
                )
            )

        return results

    async def get_product_by_id_or_slug(self, identifier: str) -> Optional[ProductDetailResponse]:
        client = self._client()
        categories = await self._load_active_categories()
        category_map = {str(row["id"]): row for row in categories}
        category_ids = list(category_map.keys())
        if not category_ids:
            return None

        # Resolve by exact identifier fields in a deterministic order.
        row = None
        lookup_fields = ("product_id", "slug", "legacy_id")

        try:
            UUID(identifier)
            lookup_fields += ("id",)
        except (ValueError, AttributeError, TypeError):
            pass

        for field in lookup_fields:
            query = client.table("products").select("*").eq("active", True)
            if settings.PHASE1_SCHEMA_READY:
                query = query.eq("publication_status", "published")
            response = query.in_("category_id", category_ids).eq(field, identifier).limit(1).execute()
            if response.data:
                row = response.data[0]
                break

        if row is None:
            return None
        subcategory = category_map.get(str(row["subcategory_id"])) if row.get("subcategory_id") else None
        if row.get("subcategory_id") and (not subcategory or not subcategory.get("active")):
            return None

        variants_response = (
            client.table("product_variants")
            .select("*")
            .eq("product_id", row["id"])
            .eq("active", True)
            .execute()
        )
        images_response = (
            client.table("product_images")
            .select("*")
            .eq("product_id", row["id"])
            .order("sort_order")
            .execute()
        )

        category = category_map.get(str(row["category_id"]))
        if not category:
            return None

        return self._build_product(
            row,
            category,
            subcategory,
            variants_response.data or [],
            images_response.data or [],
            detail=True,
            availability=self._inventory_availability(client, variants_response.data or []),
        )

    async def get_product_variants(self, identifier: str) -> Optional[List[ProductVariantPublic]]:
        product = await self.get_product_by_id_or_slug(identifier)
        return product.variants if product else None

    async def get_product_images(self, identifier: str) -> Optional[List[ProductImageResponse]]:
        product = await self.get_product_by_id_or_slug(identifier)
        return product.gallery_images if product else None


catalog_service = CatalogService()
