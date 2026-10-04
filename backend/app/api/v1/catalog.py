"""Eternal Sundari — Catalog API endpoints."""

from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.schemas.catalog import (
    CategoryResponse,
    ErrorResponse,
    ProductDetailResponse,
    ProductImageResponse,
    ProductSummaryResponse,
    ProductVariantPublic,
)
from app.services.catalog import CatalogUnavailableError, catalog_service

router = APIRouter(prefix="", tags=["Catalog"])


def _catalog_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="The atelier catalog is temporarily unavailable. Please try again shortly.",
        headers={"Retry-After": "30"},
    )


@router.get("/categories", response_model=List[CategoryResponse])
async def list_categories() -> List[CategoryResponse]:
    try:
        return await catalog_service.get_categories()
    except CatalogUnavailableError:
        raise _catalog_unavailable()


@router.get("/products", response_model=List[ProductSummaryResponse])
async def list_products(
    category: Optional[str] = Query(None),
    subcategory: Optional[str] = Query(None),
    featured: Optional[bool] = Query(None),
    bestseller: Optional[bool] = Query(None),
    new_arrival: Optional[bool] = Query(None),
    sort: str = Query("featured", pattern="^(featured|newest|price-asc|price-desc|bestseller)$"),
) -> List[ProductSummaryResponse]:
    try:
        return await catalog_service.get_products(
            category=category,
            subcategory=subcategory,
            featured=featured,
            bestseller=bestseller,
            new_arrival=new_arrival,
            sort=sort,
        )
    except CatalogUnavailableError:
        raise _catalog_unavailable()


@router.get(
    "/products/{product_id}",
    response_model=ProductDetailResponse,
    responses={404: {"model": ErrorResponse}},
)
async def get_product(product_id: str) -> ProductDetailResponse:
    try:
        product = await catalog_service.get_product_by_id_or_slug(product_id)
    except CatalogUnavailableError:
        raise _catalog_unavailable()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product '{product_id}' not found in atelier catalog",
        )
    return product


@router.get("/products/{product_id}/variants", response_model=List[ProductVariantPublic])
async def get_product_variants(product_id: str) -> List[ProductVariantPublic]:
    try:
        variants = await catalog_service.get_product_variants(product_id)
    except CatalogUnavailableError:
        raise _catalog_unavailable()

    if variants is None:
        raise HTTPException(status_code=404, detail=f"Product '{product_id}' not found")
    return variants


@router.get("/products/{product_id}/images", response_model=List[ProductImageResponse])
async def get_product_images(product_id: str) -> List[ProductImageResponse]:
    try:
        images = await catalog_service.get_product_images(product_id)
    except CatalogUnavailableError:
        raise _catalog_unavailable()

    if images is None:
        raise HTTPException(status_code=404, detail=f"Product '{product_id}' not found")
    return images
