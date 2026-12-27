"""Transactional order RPC client and isolated Razorpay test adapter."""
import hashlib
import hmac
import json
import re
from decimal import Decimal, InvalidOperation
from uuid import UUID
import httpx

from app.schemas.orders import OrderSummary


class OrderError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def rpc(db, name, params):
    try:
        return db.rpc(name, params).execute().data
    except Exception as exc:
        tag = getattr(exc, "message", "")
        if tag in {"ES_OWNER_INVALID", "ES_GUEST_EXPIRED"}:
            raise OrderError(401, "Invalid or expired checkout session.") from None
        if tag == "ES_ORDER_NOT_FOUND":
            raise OrderError(404, "Order not found.") from None
        if tag in {"ES_CHECKOUT_CONFLICT", "ES_STOCK_UNAVAILABLE", "ES_PRICE_CHANGED",
                   "ES_PIN_UNAVAILABLE", "ES_PAYMENT_UNAVAILABLE", "ES_COUPON_INVALID"}:
            raise OrderError(409, "Checkout changed or is unavailable. Review your order.") from None
        raise OrderError(503, "Order service unavailable; retry with the same request key.") from None


def begin_order(db, identity, payload, key: UUID):
    body = payload.model_dump(mode="json")
    body["items"].sort(key=lambda x: x["variant_id"])
    body["expected_total"] = format(payload.expected_total, ".2f")
    fingerprint = hashlib.sha256(json.dumps(body, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    return OrderSummary.model_validate(rpc(db, "phase1_begin_order", {
        **identity.params(), "p_key": str(key), "p_request_hash": fingerprint, "p_body": body
    }))


def read_order(db, identity, order_id):
    return OrderSummary.model_validate(rpc(db, "phase1_read_order", {
        **identity.params(), "p_order": str(order_id)
    }))


def list_orders(db, identity, limit, offset):
    rows = rpc(db, "phase1_list_orders", {**identity.params(), "p_limit": limit, "p_offset": offset})
    return [OrderSummary.model_validate(row) for row in rows]


def paise(value):
    try:
        amount = Decimal(str(value)) * 100
    except (InvalidOperation, ValueError, TypeError):
        raise OrderError(503, "Invalid payment amount.") from None
    if not amount.is_finite() or amount != amount.to_integral_value() or amount <= 0:
        raise OrderError(503, "Invalid payment amount.")
    return int(amount)


def test_payment_ready(settings):
    return (settings.PHASE1_SCHEMA_READY and settings.PHASE1_COMMERCE_RPC_READY and settings.PHASE1_ORDER_RPC_READY
            and settings.PHASE1_PAYMENT_TEST_READY
            and settings.ENVIRONMENT.lower() in {"development", "staging", "test"}
            and bool(re.fullmatch(r"rzp_test_[A-Za-z0-9]+", settings.RAZORPAY_KEY_ID))
            and bool(settings.RAZORPAY_KEY_SECRET.strip())
            and bool(settings.RAZORPAY_WEBHOOK_SECRET.strip())
            and bool(re.fullmatch(r"acc_[A-Za-z0-9]+", settings.RAZORPAY_TEST_ACCOUNT_ID)))


def start_payment(db, identity, order_id, settings, *, transport=None):
    if not test_payment_ready(settings):
        raise OrderError(503, "Test payments are disabled.")
    args = {**identity.params(), "p_order": str(order_id)}
    claim = rpc(db, "phase1_claim_payment", args)
    amount = paise(claim["amount"])
    provider_order = claim.get("provider_order_id")
    if not provider_order:
        if claim.get("should_create") is not True:
            raise OrderError(409, "Payment initiation already attempted; reconciliation required.")
        # One claim only. On timeout or persistence failure do not create another
        # provider order automatically, because the outcome may be ambiguous.
        try:
            with httpx.Client(timeout=10, transport=transport, follow_redirects=False, trust_env=False) as client:
                response = client.post("https://api.razorpay.com/v1/orders",
                    auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
                    json={"amount": amount, "currency": "INR", "receipt": str(order_id), "partial_payment": False})
                response.raise_for_status()
                data = response.json()
            provider_order = data["id"]
            if (not re.fullmatch(r"order_[A-Za-z0-9]+", provider_order)
                    or data["amount"] != amount or data["currency"] != "INR"
                    or data["receipt"] != str(order_id)):
                raise ValueError("Unexpected provider response")
            rpc(db, "phase1_attach_payment", {**args, "p_provider_order": provider_order})
        except Exception:
            raise OrderError(503, "Payment initiation outcome uncertain; do not retry with a new order.") from None
    return {"mode": "test", "key_id": settings.RAZORPAY_KEY_ID,
            "provider_order_id": provider_order, "amount": amount, "currency": "INR"}


def captured_event(raw, signature, event_id, settings):
    if not test_payment_ready(settings):
        raise OrderError(503, "Test payments are disabled.")
    expected = hmac.new(settings.RAZORPAY_WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    if not signature or not re.fullmatch(r"[a-f0-9]{64}", signature) or not hmac.compare_digest(expected, signature):
        raise OrderError(401, "Invalid webhook signature.")
    if not event_id or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", event_id):
        raise OrderError(400, "Invalid webhook event ID.")
    try:
        data = json.loads(raw)
        if data["account_id"] != settings.RAZORPAY_TEST_ACCOUNT_ID:
            raise ValueError
        if data["event"] != "payment.captured":
            return None
        p = data["payload"]["payment"]["entity"]
        if (p["status"] != "captured" or p["captured"] is not True or p["currency"] != "INR"
                or type(p["amount"]) is not int or p["amount"] <= 0
                or not re.fullmatch(r"order_[A-Za-z0-9]+", p["order_id"])
                or not re.fullmatch(r"pay_[A-Za-z0-9]+", p["id"])):
            raise ValueError
        return {"p_event": event_id, "p_provider_order": p["order_id"],
                "p_provider_payment": p["id"], "p_paise": p["amount"]}
    except (ValueError, TypeError, KeyError, AttributeError):
        raise OrderError(400, "Invalid captured payment data.") from None
