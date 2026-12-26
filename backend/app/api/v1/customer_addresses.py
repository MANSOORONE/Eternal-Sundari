"""Customer-owned saved-address endpoints. Identity comes from shared auth."""
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from app.api.dependencies import get_current_user
from app.db.supabase import get_supabase_client
from app.core.config import settings
from app.schemas.customer_address import AddressCreate, AddressResponse, AddressUpdate

logger = logging.getLogger("eternal_sundari.api.customer_addresses")
router = APIRouter(prefix="/customer/addresses", tags=["Customer Addresses"])


def _db():
    db = get_supabase_client()
    if db is None:
        raise HTTPException(status_code=503, detail="Address service is unavailable.")
    return db


def _customer_id(current_user: dict) -> str:
    user_id = current_user.get("id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return str(user_id)


def _run(operation, message: str):
    try:
        return operation()
    except HTTPException:
        raise
    except Exception as exc:
        # The unique partial index in migration 005 is the final guard against
        # concurrent requests setting multiple default addresses.
        if "uq_customer_addresses_one_default" in str(exc):
            raise HTTPException(status_code=409, detail="Another address was set as default. Refresh and try again.") from None
        logger.exception("Customer address database operation failed.")
        raise HTTPException(status_code=503, detail=message) from None


def _atomic_ready():
    return settings.PHASE1_SCHEMA_READY and settings.PHASE1_COMMERCE_RPC_READY


def _atomic_write(current_user, operation, address_id=None, payload=None):
    if current_user.get("role") != "customer":
        raise HTTPException(403, "Customer account required.")
    try:
        result = _db().rpc("phase1_address_write", {
            "p_customer": _customer_id(current_user),
            "p_address": str(address_id) if address_id is not None else None,
            "p_operation": operation,
            "p_payload": payload or {},
        }).execute().data
        if not isinstance(result, dict):
            raise RuntimeError("Missing address result")
        return result
    except HTTPException:
        raise
    except Exception as exc:
        tag = getattr(exc, "message", "")
        if tag == "ES_ADDRESS_NOT_FOUND":
            raise HTTPException(404, "Address not found.") from None
        if tag == "ES_DEFAULT_REQUIRED":
            raise HTTPException(409, "Choose another default address first.") from None
        if tag == "ES_INVALID_ADDRESS":
            raise HTTPException(400, "Invalid address request.") from None
        raise HTTPException(503, "Address service unavailable.") from None


def _list(db, customer_id: str):
    return (db.table("customer_addresses").select("*").eq("customer_id", customer_id)
            .order("is_default", desc=True).order("created_at", desc=True).execute().data or [])


def _clear_default(db, customer_id: str):
    db.table("customer_addresses").update({"is_default": False}).eq("customer_id", customer_id).eq("is_default", True).execute()


@router.get("", response_model=list[AddressResponse])
def list_addresses(current_user: dict = Depends(get_current_user)):
    customer_id = _customer_id(current_user)
    return _run(lambda: _list(_db(), customer_id), "Unable to load saved addresses.")


@router.post("", response_model=AddressResponse, status_code=status.HTTP_201_CREATED)
def create_address(payload: AddressCreate, current_user: dict = Depends(get_current_user)):
    if _atomic_ready():
        return _atomic_write(current_user, "create", payload=payload.model_dump(mode="json"))
    customer_id = _customer_id(current_user)
    def operation():
        db = _db()
        existing = _list(db, customer_id)
        make_default = bool(payload.is_default or not existing)
        if make_default and settings.PHASE1_SCHEMA_READY:
            raise HTTPException(status_code=503, detail="Atomic default-address creation is not yet enabled.")
        if make_default:
            _clear_default(db, customer_id)
        data = payload.model_dump()
        data.update(customer_id=customer_id, is_default=make_default)
        result = db.table("customer_addresses").insert(data).execute()
        if not result.data:
            raise HTTPException(status_code=503, detail="Unable to save the address.")
        return result.data[0]
    return _run(operation, "Unable to save the address.")


@router.patch("/{address_id}", response_model=AddressResponse)
def update_address(address_id: UUID, payload: AddressUpdate, current_user: dict = Depends(get_current_user)):
    customer_id = _customer_id(current_user)
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Provide at least one address field to update.")
    if _atomic_ready():
        return _atomic_write(current_user, "update", address_id, changes)
    if settings.PHASE1_SCHEMA_READY and "is_default" in changes:
        if changes == {"is_default": True}:
            return set_default(address_id, current_user)
        raise HTTPException(status_code=409, detail="Use the default-address endpoint separately from address edits.")
    def operation():
        db = _db()
        found = db.table("customer_addresses").select("id").eq("id", str(address_id)).eq("customer_id", customer_id).limit(1).execute()
        if not found.data:
            raise HTTPException(status_code=404, detail="Address not found.")
        if changes.get("is_default") is True:
            _clear_default(db, customer_id)
        result = db.table("customer_addresses").update(changes).eq("id", str(address_id)).eq("customer_id", customer_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Address not found.")
        return result.data[0]
    return _run(operation, "Unable to update the address.")


@router.post("/{address_id}/default", response_model=AddressResponse)
def set_default(address_id: UUID, current_user: dict = Depends(get_current_user)):
    if _atomic_ready():
        return _atomic_write(current_user, "default", address_id)
    customer_id = _customer_id(current_user)
    def operation():
        db = _db()
        found = db.table("customer_addresses").select("id").eq("id", str(address_id)).eq("customer_id", customer_id).limit(1).execute()
        if not found.data:
            raise HTTPException(status_code=404, detail="Address not found.")
        if settings.PHASE1_SCHEMA_READY:
            db.rpc("phase1_set_default_address", {"p_customer": customer_id, "p_address": str(address_id)}).execute()
            result = db.table("customer_addresses").select("*").eq("id", str(address_id)).eq("customer_id", customer_id).limit(1).execute()
        else:
            _clear_default(db, customer_id)
            result = db.table("customer_addresses").update({"is_default": True}).eq("id", str(address_id)).eq("customer_id", customer_id).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Address not found.")
        return result.data[0]
    return _run(operation, "Unable to change the default address.")


@router.delete("/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_address(address_id: UUID, current_user: dict = Depends(get_current_user)):
    if _atomic_ready():
        _atomic_write(current_user, "delete", address_id)
        return None
    customer_id = _customer_id(current_user)
    def operation():
        db = _db()
        found = db.table("customer_addresses").select("id,is_default").eq("id", str(address_id)).eq("customer_id", customer_id).limit(1).execute()
        if not found.data:
            raise HTTPException(status_code=404, detail="Address not found.")
        was_default = bool(found.data[0]["is_default"])
        if was_default and settings.PHASE1_SCHEMA_READY:
            raise HTTPException(status_code=503, detail="Atomic default-address deletion is not yet enabled.")
        db.table("customer_addresses").delete().eq("id", str(address_id)).eq("customer_id", customer_id).execute()
        if was_default:
            remaining = _list(db, customer_id)
            if remaining:
                db.table("customer_addresses").update({"is_default": True}).eq("id", remaining[0]["id"]).eq("customer_id", customer_id).execute()
        return None
    return _run(operation, "Unable to delete the address.")
