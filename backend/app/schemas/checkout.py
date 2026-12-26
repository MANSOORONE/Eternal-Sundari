"""Read-only checkout estimate contract; no client-supplied price or identity."""
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class QuoteItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    variant_id: UUID
    quantity: int = Field(strict=True, ge=1, le=99)


class QuoteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[QuoteItem] = Field(min_length=1, max_length=50)
    pin: str = Field(pattern=r"^[0-9]{6}$")
    payment_method: Literal["online", "cod"]


class QuoteLine(BaseModel):
    variant_id: UUID
    product_id: UUID
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class QuoteResponse(BaseModel):
    currency: Literal["INR"] = "INR"
    items: list[QuoteLine]
    subtotal: Decimal
    shipping: Decimal
    cod_fee: Decimal
    grand_total: Decimal
    free_shipping_threshold: Decimal
    estimate_only: Literal[True] = True
    checkout_enabled: Literal[False] = False
