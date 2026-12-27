"""Increment 3 routes. All side effects remain disabled by default."""
from uuid import UUID
from fastapi import APIRouter, Depends, Header, HTTPException, Request, Query

from starlette.concurrency import run_in_threadpool

from app.api.v1.commerce import owner, no_store
from app.core.config import settings
from app.db.supabase import get_supabase_client
from app.schemas.orders import OrderRequest, OrderSummary
from app.services.orders import OrderError, begin_order, read_order, list_orders, start_payment, captured_event, rpc, test_payment_ready

router = APIRouter(tags=["Transactional Checkout"], dependencies=[Depends(no_store)])


def gate():
    if not (settings.PHASE1_SCHEMA_READY and settings.PHASE1_COMMERCE_RPC_READY
            and settings.PHASE1_ORDER_RPC_READY and settings.ENVIRONMENT.lower() in {"development", "staging", "test"}):
        raise HTTPException(503, "Transactional checkout is disabled.")


def database():
    gate()
    db = get_supabase_client()
    if db is None:
        raise HTTPException(503, "Order service unavailable.")
    return db


def run(fn):
    try:
        return fn()
    except OrderError as exc:
        raise HTTPException(exc.status, exc.message) from None


@router.post("/orders", response_model=OrderSummary, dependencies=[Depends(gate)])
def create_order(payload: OrderRequest, key: UUID = Header(alias="Idempotency-Key"), identity=Depends(owner)):
    # No OTP provider configured; never create/confirm a COD order without verification.
    if payload.payment_method == "cod":
        raise HTTPException(503, "COD checkout requires the reviewed OTP provider.")
    if not test_payment_ready(settings):
        raise HTTPException(503, "Test checkout is disabled.")
    return run(lambda: begin_order(database(), identity, payload, key))


@router.get("/orders", response_model=list[OrderSummary], dependencies=[Depends(gate)])
def history(limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0, le=10000), identity=Depends(owner)):
    return run(lambda: list_orders(database(), identity, limit, offset))


@router.get("/orders/{order_id}", response_model=OrderSummary, dependencies=[Depends(gate)])
def get_order(order_id: UUID, identity=Depends(owner)):
    return run(lambda: read_order(database(), identity, order_id))


@router.post("/orders/{order_id}/payment", dependencies=[Depends(gate)])
def payment(order_id: UUID, identity=Depends(owner)):
    return run(lambda: start_payment(database(), identity, order_id, settings))


@router.post("/payments/razorpay/webhook", dependencies=[Depends(gate)])
async def webhook(request: Request, signature: str | None = Header(None, alias="X-Razorpay-Signature"),
                  event_id: str | None = Header(None, alias="X-Razorpay-Event-Id")):
    if not test_payment_ready(settings):
        raise HTTPException(503, "Test payments are disabled.")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 256_000:
            raise HTTPException(413, "Webhook payload too large.")
    params = run(lambda: captured_event(bytes(body), signature, event_id, settings))
    if params is None:
        return {"status": "ignored"}
    return await run_in_threadpool(lambda: run(lambda: rpc(database(), "phase1_capture_payment", params)))
