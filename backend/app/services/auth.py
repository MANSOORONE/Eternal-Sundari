"""Customer authentication service for Eternal Sundari."""
import logging
from typing import Any

from fastapi import HTTPException, status
from supabase import Client, create_client

from app.core.config import settings
from app.db.supabase import get_supabase_client
from app.schemas.auth import LoginRequest, SignupRequest

logger = logging.getLogger("eternal_sundari.services.auth")


class AuthService:
    """Uses Supabase Auth for identity and PostgreSQL for customer profiles."""

    @staticmethod
    def _auth_client() -> Client:
        if not (settings.SUPABASE_URL.strip() and settings.SUPABASE_ANON_KEY.strip()):
            raise HTTPException(503, "Authentication is not configured.")
        try:
            return create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        except Exception:
            logger.exception("Could not initialize the Supabase Auth client.")
            raise HTTPException(503, "Authentication service is unavailable.") from None

    @staticmethod
    def _profile_client() -> Client:
        client = get_supabase_client()
        if client is None:
            raise HTTPException(503, "Customer profile service is unavailable.")
        return client

    @staticmethod
    def _create_profile(user_id: str, full_name: str | None, phone: str | None) -> str:
        try:
            result = AuthService._profile_client().rpc(
                "create_customer_profile",
                {"p_user_id": user_id, "p_full_name": full_name,
                 "p_phone": phone, "p_avatar_url": None},
            ).execute()
            if not isinstance(result.data, str) or not result.data:
                raise RuntimeError("Profile RPC returned no customer ID.")
            return result.data
        except HTTPException:
            raise
        except Exception:
            logger.exception("Customer profile creation failed for user ID %s.", user_id)
            raise HTTPException(
                503,
                "Your authentication account may have been created, but customer profile "
                "setup is incomplete. Please contact support before trying to register again.",
            ) from None

    @staticmethod
    def _get_profile(user_id: str) -> dict[str, Any]:
        columns = "id,customer_id,admin_id,email,full_name,phone,role,avatar_url"
        if settings.PHASE1_SCHEMA_READY:
            columns += ",account_status"
        try:
            result = (
                AuthService._profile_client().table("profiles")
                .select(columns)
                .eq("id", user_id).maybe_single().execute()
            )
            if not result.data:
                raise RuntimeError("Profile row is missing.")
            return result.data
        except HTTPException:
            raise
        except Exception:
            logger.exception("Profile lookup failed for user ID %s.", user_id)
            raise HTTPException(503, "Customer profile service is unavailable.") from None

    @staticmethod
    def _user_data(response: Any) -> Any:
        user = getattr(response, "user", None)
        if user is None:
            raise HTTPException(401, "Authentication failed.")
        return user

    @staticmethod
    def signup(request: SignupRequest) -> dict[str, Any]:
        options = {"data": {"full_name": request.full_name, "phone": request.phone}}
        try:
            redirect = settings.email_confirmation_redirect
        except ValueError:
            raise HTTPException(503, "Email confirmation redirect is not configured correctly.") from None
        if redirect:
            options["email_redirect_to"] = redirect
        try:
            response = AuthService._auth_client().auth.sign_up({
                "email": str(request.email),
                "password": request.password,
                "options": options,
            })
        except HTTPException:
            raise
        except Exception:
            logger.info("Supabase signup request failed.")
            raise HTTPException(400, "Unable to create an account with those details.") from None

        user = AuthService._user_data(response)
        session = getattr(response, "session", None)
        # With email confirmation enabled, Supabase may return an unverified
        # user or an obfuscated identity for an existing account. Never use
        # either as authority for a privileged profile write.
        if session is None or not getattr(session, "access_token", None):
            return {
                "message": (
                    "If confirmation is required, check your email. "
                    "If you already have an account, sign in with your existing password."
                ),
                "customer_id": None,
                "email_confirmation_required": True,
            }
        customer_id = AuthService._create_profile(str(user.id), request.full_name, request.phone)
        return {
            "message": "Account created successfully. You can now sign in.",
            "customer_id": customer_id,
            "email_confirmation_required": False,
        }

    @staticmethod
    def login(request: LoginRequest) -> dict[str, Any]:
        try:
            response = AuthService._auth_client().auth.sign_in_with_password({
                "email": str(request.email), "password": request.password,
            })
        except Exception:
            raise HTTPException(401, "Invalid email or password.") from None

        user = AuthService._user_data(response)
        session = getattr(response, "session", None)
        if session is None or not getattr(session, "access_token", None):
            raise HTTPException(401, "Login did not return a valid session.")
        email = getattr(user, "email", None)
        if not email:
            raise HTTPException(401, "The account has no verified email address.")

        user_id = str(user.id)
        # Signup may have deferred profile creation until the first successful
        # password login. Use metadata only for optional display/contact fields,
        # never for authorization or verified phone state.
        metadata = getattr(user, "user_metadata", None)
        metadata = metadata if isinstance(metadata, dict) else {}
        def optional_text(key: str, maximum: int) -> str | None:
            value = metadata.get(key)
            if isinstance(value, str) and 0 < len(value.strip()) <= maximum:
                return value.strip()
            return None
        customer_id = AuthService._create_profile(
            user_id, optional_text("full_name", 120), optional_text("phone", 30)
        )
        profile = AuthService._get_profile(user_id)
        if settings.PHASE1_SCHEMA_READY and profile.get("account_status") != "active":
            raise HTTPException(403, "Account is not active.")
        role = profile.get("role")
        if role not in ("customer", "admin"):
            logger.error("Unexpected profile role for user ID %s.", user_id)
            raise HTTPException(403, "Account role is invalid.")

        return {
            "access_token": session.access_token,
            "refresh_token": session.refresh_token,
            "token_type": "bearer",
            "expires_in": getattr(session, "expires_in", None),
            "user": {
                "id": user_id,
                "email": email,
                "customer_id": profile.get("customer_id") or customer_id,
                "full_name": profile.get("full_name"),
                "role": role,
            },
        }
