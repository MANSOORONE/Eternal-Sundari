"""Customer/guest cart and wishlist API, disabled until separately reviewed RPCs exist."""
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials

from app.api.dependencies import bearer_scheme, get_current_user
from app.core.config import settings
from app.db.supabase import get_supabase_client
from app.schemas.commerce import CartReplace, WishlistReplace, CommerceSnapshot, GuestSessionResponse
from app.services.commerce import Owner, token_hash, issue_guest, snapshot, replace_items, merge_guest
from app.services.commerce import GuestInvalid, CommerceConflict, CommerceUnavailable

router = APIRouter(prefix="/commerce", tags=["Customer Commerce"])


def gate():
    if not (settings.PHASE1_SCHEMA_READY and settings.PHASE1_COMMERCE_RPC_READY):
        raise HTTPException(503, "Customer commerce synchronization is not enabled.")


def db():
    gate()
    client = get_supabase_client()
    if client is None:
        raise HTTPException(503, "Customer commerce service unavailable.")
    return client


def _run(fn):
    try:
        return fn()
    except GuestInvalid as exc:
        raise HTTPException(401, str(exc)) from None
    except CommerceConflict as exc:
        raise HTTPException(409, str(exc)) from None
    except CommerceUnavailable as exc:
        raise HTTPException(503, str(exc)) from None


def customer(credentials):
    user = get_current_user(credentials)
    if user.get("role") != "customer" or not user.get("id"):
        raise HTTPException(403, "Customer account required.")
    return str(user["id"])


def owner(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
          guest_token: str | None = Header(None, alias="X-Guest-Token"),
          authorization: str | None = Header(None)):
    gate()
    if authorization is not None and credentials is None:
        raise HTTPException(401, "Invalid authentication header.")
    # A supplied invalid bearer must fail auth; never fall back to a guest token.
    if credentials is not None:
        if guest_token is not None:
            raise HTTPException(400, "Use the dedicated merge endpoint to combine sessions.")
        return Owner(customer_id=customer(credentials))
    return _run(lambda: Owner(guest_hash=token_hash(guest_token)))


def no_store(response: Response):
    response.headers["Cache-Control"] = "no-store"


@router.post("/guest", response_model=GuestSessionResponse, status_code=201, dependencies=[Depends(no_store)])
def create_guest():
    return _run(lambda: issue_guest(db()))


@router.get("", response_model=CommerceSnapshot, dependencies=[Depends(no_store)])
def read_commerce(identity: Owner = Depends(owner)):
    return _run(lambda: snapshot(db(), identity))


@router.put("/cart", response_model=CommerceSnapshot, dependencies=[Depends(no_store)])
def save_cart(payload: CartReplace, identity: Owner = Depends(owner)):
    return _run(lambda: replace_items(db(), identity, "cart", payload))


@router.put("/wishlist", response_model=CommerceSnapshot, dependencies=[Depends(no_store)])
def save_wishlist(payload: WishlistReplace, identity: Owner = Depends(owner)):
    return _run(lambda: replace_items(db(), identity, "wishlist", payload))


@router.post("/merge", response_model=CommerceSnapshot, dependencies=[Depends(no_store)])
def merge(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
          guest_token: str | None = Header(None, alias="X-Guest-Token")):
    gate()
    if credentials is None:
        raise HTTPException(401, "Authentication required.")
    customer_id = customer(credentials)
    return _run(lambda: merge_guest(db(), customer_id, guest_token))
