"""Authenticated customer profile management.

This router uses the verified bearer-token dependency and only updates the
profile belonging to the authenticated user's ID. Role and business IDs are
intentionally not writable through this endpoint.
"""

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_current_user
from app.db.supabase import get_supabase_client
from app.schemas.profile import CustomerProfileResponse, CustomerProfileUpdate

logger = logging.getLogger("eternal_sundari.api.customer_profile")
router = APIRouter(prefix="/customer/profile", tags=["Customer Profile"])


def _user_profile(user: Any) -> dict[str, Any]:
    """Normalize the current-user dependency's profile into a dictionary."""
    if isinstance(user, dict):
        return user
    if hasattr(user, "model_dump"):
        return user.model_dump()
    if hasattr(user, "dict"):
        return user.dict()
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Customer profile is temporarily unavailable.",
    )


@router.get("", response_model=CustomerProfileResponse)
def get_customer_profile(
    current_user: Any = Depends(get_current_user),
) -> CustomerProfileResponse:
    """Return only the authenticated customer's profile."""
    profile = _user_profile(current_user)
    return CustomerProfileResponse(**profile)


@router.patch("", response_model=CustomerProfileResponse)
def update_customer_profile(
    request: CustomerProfileUpdate,
    current_user: Any = Depends(get_current_user),
) -> CustomerProfileResponse:
    """Update editable profile fields for the authenticated customer only."""
    profile = _user_profile(current_user)
    user_id = profile.get("id")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    # Avoid exposing arbitrary profile columns or accepting role/customer_id.
    changes = request.model_dump(exclude_unset=True)
    if not changes:
        return CustomerProfileResponse(**profile)

    # Empty strings are normalized to NULL; whitespace-only names are rejected.
    if "full_name" in changes:
        name = changes["full_name"]
        if name is not None:
            name = name.strip()
            if not name:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Full name cannot be blank.",
                )
        changes["full_name"] = name
    if "phone" in changes and changes["phone"] is not None:
        phone = changes["phone"].strip()
        changes["phone"] = phone or None

    client = get_supabase_client()
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Customer profile service is unavailable.",
        )

    try:
        result = (
            client.table("profiles")
            .update(changes)
            .eq("id", str(user_id))
            .execute()
        )
        rows = result.data or []
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Customer profile not found.",
            )
        updated = dict(rows[0])
        return CustomerProfileResponse(**updated)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Could not update customer profile for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save your profile right now. Please try again.",
        ) from None
