"""Disabled-until-staging, read-only pricing endpoint."""
from fastapi import APIRouter, HTTPException

from app.core.config import settings
from app.db.supabase import get_supabase_client
from app.schemas.checkout import QuoteRequest, QuoteResponse
from app.services.checkout import build_quote, QuoteRejected, QuoteUnavailable

router = APIRouter(prefix="/checkout", tags=["Checkout"])


@router.post("/quote", response_model=QuoteResponse)
def checkout_quote(payload: QuoteRequest):
    if not settings.PHASE1_SCHEMA_READY:
        raise HTTPException(status_code=503, detail="Checkout estimates are not enabled.")
    db = get_supabase_client()
    if db is None:
        raise HTTPException(status_code=503, detail="Checkout estimates are unavailable.")
    try:
        return build_quote(db, payload)
    except QuoteRejected as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None
    except QuoteUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from None
