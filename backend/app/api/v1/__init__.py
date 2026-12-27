from fastapi import APIRouter

from app.api.v1.health import router as health_router
from app.api.v1.catalog import router as catalog_router
from app.api.v1.auth import router as auth_router
from app.api.v1.customer_profile import router as customer_profile_router


api_router = APIRouter()

api_router.include_router(health_router, tags=["Health"])
api_router.include_router(catalog_router, tags=["Catalog"])
api_router.include_router(auth_router, tags=["Authentication"])
api_router.include_router(customer_profile_router, tags=["Customer Profile"])

from app.api.v1.customer_addresses import (
    router as customer_addresses_router,
)

api_router.include_router(
    customer_addresses_router,
    tags=["Customer Addresses"],
)

from app.api.v1.checkout import router as checkout_router
api_router.include_router(checkout_router)

from app.api.v1.commerce import router as commerce_router
from app.api.v1.phase1_auth import router as phase1_auth_router
from app.api.v1.admin_access import router as admin_access_router

api_router.include_router(commerce_router)
api_router.include_router(phase1_auth_router)
api_router.include_router(admin_access_router)

from app.api.v1.orders import router as orders_router
api_router.include_router(orders_router)
