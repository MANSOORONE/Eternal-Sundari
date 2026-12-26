"""Eternal Sundari — Catalog API response schemas.

The public contract is snake_case. Frontend compatibility normalization belongs in
one client adapter (`frontend/src/services/api.js`), not duplicated in FastAPI.
Raw inventory quantities are never exposed.
"""

from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    category_id: str
    name: str
    slug: str
    parent_id: Optional[str] = None
    description: Optional[str] = None
    image_url: Optional[str] = None
    sort_order: int = 0
    active: bool = True
    subcategories: List["CategoryResponse"] = Field(default_factory=list)


class ProductVariantPublic(BaseModel):
    """Public variant data; stock quantity is intentionally excluded."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    variant_id: str
    product_id: str
    color_name: str
    color_hex: str
    color_code: str
    size: str
    in_stock: bool
    price_override: Optional[float] = None
    active: bool = True


class ProductImageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    image_id: str
    product_id: str
    url: str
    alt_text: Optional[str] = None
    is_thumbnail: bool = False
    sort_order: int = 0


class ProductColor(BaseModel):
    name: str
    hex: str
    code: str


class ProductSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    product_id: str
    legacy_id: Optional[str] = None
    sku: str
    name: str
    slug: str
    category_id: str
    subcategory_id: Optional[str] = None
    category: str
    subcategory: Optional[str] = None
    brand: str = "Eternal Sundari"
    price: float
    compare_price: Optional[float] = None
    discount_percentage: int = 0
    currency: str = "INR"
    thumbnail: Optional[str] = None
    images: List[str] = Field(default_factory=list)
    colors: List[ProductColor] = Field(default_factory=list)
    sizes: List[str] = Field(default_factory=list)
    featured: bool = False
    bestseller: bool = False
    new_arrival: bool = False
    active: bool = True
    in_stock: bool = True


class ProductDetailResponse(ProductSummaryResponse):
    description: Optional[str] = None
    short_description: Optional[str] = None
    fabric: Optional[str] = None
    occasion: Optional[str] = None
    care_instructions: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    seo_title: Optional[str] = None
    seo_description: Optional[str] = None
    variants: List[ProductVariantPublic] = Field(default_factory=list)
    gallery_images: List[ProductImageResponse] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    detail: str
    error_code: str
