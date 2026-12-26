"""Supabase bearer-token authentication and role authorization."""
import logging
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import create_client

from app.core.config import settings
from app.db.supabase import get_supabase_client

logger = logging.getLogger("eternal_sundari.api.dependencies")
bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized():
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required or session is invalid.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, Any]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized()
    if not settings.SUPABASE_URL.strip() or not settings.SUPABASE_ANON_KEY.strip():
        raise HTTPException(503, "Authentication is not configured.")

    try:
        auth = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        response = auth.auth.get_user(credentials.credentials)
        user = getattr(response, "user", None)
        user_id, email = getattr(user, "id", None), getattr(user, "email", None)
        if not user_id or not email:
            raise _unauthorized()
    except HTTPException:
        raise
    except Exception:
        logger.info("Supabase rejected or could not validate an access token.")
        raise _unauthorized() from None

    db = get_supabase_client()
    if db is None:
        raise HTTPException(503, "Customer profile service is unavailable.")
    columns = "id,customer_id,admin_id,email,full_name,phone,role,avatar_url"
    if settings.PHASE1_SCHEMA_READY:
        columns += ",account_status"
    try:
        result = (
            db.table("profiles")
            .select(columns)
            .eq("id", str(user_id))
            .maybe_single()
            .execute()
        )
        profile = result.data
    except Exception:
        logger.exception("Could not load profile for authenticated user.")
        raise HTTPException(503, "Customer profile service is unavailable.") from None

    if not profile:
        raise HTTPException(403, "No profile is associated with this account.")
    if settings.PHASE1_SCHEMA_READY and profile.get("account_status") != "active":
        raise HTTPException(403, "Account is not active.")
    profile["email"] = email  # verified Auth identity; role comes from DB
    return profile


def require_admin(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    # Do not treat a coarse legacy role as Phase 1 admin authorization.
    if settings.PHASE1_SCHEMA_READY:
        raise HTTPException(403, "Phase 1 administrator authorization is not enabled.")
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    return current_user
