"""Server-controlled guest identity and transactional RPC contract."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import re
import secrets

from app.schemas.commerce import CommerceSnapshot


class CommerceError(RuntimeError):
    pass


class GuestInvalid(CommerceError):
    pass


class CommerceConflict(CommerceError):
    pass


class CommerceUnavailable(CommerceError):
    pass


def token_hash(token):
    if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise GuestInvalid("Invalid or expired guest session.")
    return sha256(token.encode("ascii")).hexdigest()


@dataclass(frozen=True)
class Owner:
    customer_id: str | None = None
    guest_hash: str | None = None

    def __post_init__(self):
        if (self.customer_id is None) == (self.guest_hash is None):
            raise GuestInvalid("Exactly one customer or guest identity is required.")

    def params(self):
        return {"p_customer": self.customer_id, "p_guest_hash": self.guest_hash}


def issue_guest(db, *, now=None):
    # 256 bits of entropy. Raw bearer secret is returned once; DB stores only its hash.
    raw = secrets.token_urlsafe(32)
    expires = (now or datetime.now(timezone.utc)) + timedelta(days=30)
    try:
        db.table("commerce_guest_sessions").insert({
            "token_hash": token_hash(raw), "expires_at": expires.isoformat()
        }).execute()
    except Exception:
        raise CommerceUnavailable("Guest service unavailable.") from None
    return {"guest_token": raw, "expires_at": expires.isoformat()}


def _rpc(db, name, values):
    try:
        return CommerceSnapshot.model_validate(db.rpc(name, values).execute().data)
    except Exception as exc:
        # Only whitelisted server error tags are surfaced; never echo DB errors or tokens.
        message = getattr(exc, "message", "")
        if message in ("ES_GUEST_EXPIRED", "ES_OWNER_INVALID"):
            raise GuestInvalid("Invalid or expired commerce session.") from None
        if message in ("ES_REVISION_CONFLICT", "ES_INVALID_ITEMS"):
            raise CommerceConflict("Cart or wishlist changed, or item limits were exceeded. Refresh and retry.") from None
        raise CommerceUnavailable("Customer commerce service unavailable.") from None


def snapshot(db, owner):
    return _rpc(db, "phase1_commerce_snapshot", owner.params())


def replace_items(db, owner, kind, body):
    if kind not in ("cart", "wishlist"):
        raise CommerceConflict("Invalid item type.")
    payload = body.model_dump(mode="json")
    return _rpc(db, "phase1_commerce_replace", {
        **owner.params(), "p_kind": kind, "p_revision": payload["revision"], "p_items": payload["items"]
    })


def merge_guest(db, customer_id, token):
    return _rpc(db, "phase1_commerce_merge", {
        "p_customer": customer_id, "p_guest_hash": token_hash(token)
    })
