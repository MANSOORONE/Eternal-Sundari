from fastapi import APIRouter
from app.schemas.health import HealthResponse

router = APIRouter()


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health Check",
    description="Returns backend server health status."
)
async def health_check() -> HealthResponse:
    """
    Health check endpoint to verify backend service availability.
    """
    return HealthResponse(status="ok")
