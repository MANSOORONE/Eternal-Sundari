from fastapi import APIRouter, HTTPException, Response

from app.core.config import settings
from app.db.supabase import get_supabase_client
from app.schemas.auth import LoginResponse
from app.schemas.phase1_auth import OtpDestination, OtpVerify, GoogleSignIn, GoogleChallenge
from app.services.phase1_auth import start_otp, verify_otp, issue_google_nonce, google_sign_in

router = APIRouter(prefix="/auth", tags=["Authentication"])


def gate(response: Response):
    response.headers["Cache-Control"] = "no-store"
    if not (settings.PHASE1_SCHEMA_READY and settings.PHASE1_AUTH_PROVIDERS_READY):
        raise HTTPException(503, "Additional authentication providers are not enabled.")


def db():
    client = get_supabase_client()
    if client is None:
        raise HTTPException(503, "Authentication service unavailable.")
    return client


@router.post("/otp/start", status_code=202)
def otp_start(payload: OtpDestination, response: Response):
    gate(response)
    return start_otp(payload)


@router.post("/otp/verify", response_model=LoginResponse)
def otp_verify(payload: OtpVerify, response: Response):
    gate(response)
    return verify_otp(payload)


@router.post("/google/challenge", response_model=GoogleChallenge, status_code=201)
def google_challenge(response: Response):
    gate(response)
    return issue_google_nonce(db())


@router.post("/google", response_model=LoginResponse)
def google_login(payload: GoogleSignIn, response: Response):
    gate(response)
    return google_sign_in(db(), payload)
