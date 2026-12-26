from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials

from app.api.dependencies import bearer_scheme, get_current_user
from app.core.config import settings
from app.db.supabase import get_supabase_client
from app.services.auth import AuthService
from app.services.admin_access import evaluate_admin, enforce_permission

router = APIRouter(prefix="/admin", tags=["Admin Authorization"])


def admin_access(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)):
    if not (settings.PHASE1_SCHEMA_READY and settings.PHASE1_ADMIN_READY):
        raise HTTPException(503, "Administrator authorization is not enabled.")
    if credentials is None:
        raise HTTPException(401, "Authentication required.")
    profile = get_current_user(credentials)
    # get_current_user validates Auth identity; the official SDK independently verifies
    # the exact JWT's claims. Never trust a client-supplied AAL or decoded payload.
    try:
        result = AuthService._auth_client().auth.get_claims(jwt=credentials.credentials)
        claims = result.get("claims") if isinstance(result, dict) else getattr(result, "claims", None)
        if not isinstance(claims, dict):
            raise ValueError
    except Exception:
        raise HTTPException(401, "Administrator session could not be verified.") from None
    db = get_supabase_client()
    if db is None:
        raise HTTPException(503, "Administrator authorization unavailable.")
    return evaluate_admin(db, profile, claims)


def require_permission(permission):
    def dependency(access=Depends(admin_access)):
        return enforce_permission(access, permission)
    return dependency


@router.get("/me")
def me(response: Response, access=Depends(admin_access)):
    response.headers["Cache-Control"] = "no-store"
    return access
