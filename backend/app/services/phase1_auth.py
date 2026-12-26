"""Provider-mediated sign-in. No provider is activated by this source change."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import re
import secrets

from fastapi import HTTPException

from app.services.auth import AuthService


def destination(payload):
    if payload.email is not None:
        return {"email": str(payload.email)}, "email"
    return {"phone": payload.phone}, "sms"


def start_otp(payload):
    credentials, channel = destination(payload)
    # Existing profile schema requires a verified email. A phone sign-in must
    # belong to an existing linked Auth account; don't create phone-only accounts.
    credentials["options"] = {"should_create_user": channel == "email"}
    auth = AuthService._auth_client().auth
    try:
        auth.sign_in_with_otp(credentials)
    except Exception:
        # A generic response prevents account enumeration. Provider rate limiting,
        # CAPTCHA and monitoring are mandatory before enabling public traffic.
        pass
    return {"message": "If eligible, a verification code will be sent."}


def _verified_identity(client, response):
    session = getattr(response, "session", None)
    if session is None or not getattr(session, "access_token", None) or not getattr(session, "refresh_token", None):
        raise HTTPException(401, "Authentication failed.")
    # Independently ask Auth to verify the exact issued access token.
    try:
        user = client.auth.get_user(session.access_token).user
    except Exception:
        raise HTTPException(401, "Authentication failed.") from None
    if not user or not getattr(user, "id", None) or not getattr(user, "email", None) or not getattr(user, "email_confirmed_at", None):
        raise HTTPException(403, "A verified email identity is required.")
    return user, session


def finish_customer(client, response):
    user, session = _verified_identity(client, response)
    uid = str(user.id)
    # Protected RPC refuses incompatible existing roles. Never use user_metadata.
    customer_id = AuthService._create_profile(uid, None, None)
    profile = AuthService._get_profile(uid)
    if profile.get("role") != "customer" or profile.get("account_status") != "active":
        raise HTTPException(403, "Customer account is not active.")
    return {"access_token": session.access_token, "refresh_token": session.refresh_token,
            "token_type": "bearer", "expires_in": getattr(session, "expires_in", None),
            "user": {"id": uid, "email": user.email, "customer_id": customer_id,
                     "full_name": profile.get("full_name"), "role": "customer"}}


def verify_otp(payload):
    credentials, channel = destination(payload)
    token = payload.token.get_secret_value()
    if not re.fullmatch(r"[0-9]{6,10}", token):
        raise HTTPException(401, "Invalid or expired verification code.")
    client = AuthService._auth_client()
    try:
        response = client.auth.verify_otp({**credentials, "token": token, "type": channel})
    except Exception:
        raise HTTPException(401, "Invalid or expired verification code.") from None
    return finish_customer(client, response)


def issue_google_nonce(db):
    raw = secrets.token_urlsafe(32)
    digest = sha256(raw.encode("ascii")).hexdigest()
    expires = datetime.now(timezone.utc) + timedelta(minutes=5)
    try:
        db.table("google_login_challenges").insert({"nonce_hash": digest, "expires_at": expires.isoformat()}).execute()
    except Exception:
        raise HTTPException(503, "Google sign-in is unavailable.") from None
    # Google receives the SHA-256 hex digest; Supabase receives raw nonce.
    return {"nonce": raw, "hashed_nonce": digest, "expires_at": expires.isoformat()}


def google_sign_in(db, payload):
    raw = payload.nonce.get_secret_value()
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}", raw):
        raise HTTPException(401, "Invalid sign-in challenge.")
    try:
        used = db.rpc("phase1_consume_google_nonce", {"p_nonce_hash": sha256(raw.encode("ascii")).hexdigest()}).execute().data
    except Exception:
        raise HTTPException(503, "Google sign-in is unavailable.") from None
    if used is not True:
        raise HTTPException(401, "Invalid or expired sign-in challenge.")
    client = AuthService._auth_client()
    try:
        response = client.auth.sign_in_with_id_token({
            "provider": "google", "token": payload.id_token.get_secret_value(), "nonce": raw
        })
    except Exception:
        raise HTTPException(401, "Google sign-in could not be verified.") from None
    return finish_customer(client, response)
