from fastapi import APIRouter
from app.api.v1.health import router as health_router
from app.api.v1.catalog import router as catalog_router

api_router = APIRouter()
api_router.include_router(health_router, tags=["Health"])
api_router.include_router(catalog_router, tags=["Catalog"])
