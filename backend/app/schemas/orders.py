"""Order requests never accept prices, payment status or owner identities."""
from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from typing_extensions import Annotated
from app.schemas.checkout import QuoteItem

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class OrderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[QuoteItem] = Field(min_length=1, max_length=50)
    contact_name: NonBlank
    contact_phone: str = Field(pattern=r"^\+91[6-9][0-9]{9}$")
    contact_email: str | None = Field(default=None, max_length=254)
    address_line: NonBlank
    pin: str = Field(pattern=r"^[0-9]{6}$")
    payment_method: Literal["online", "cod"]
    coupon: str | None = Field(default=None, pattern=r"^[A-Z0-9_-]{1,40}$")
    # Explicit shopper consent to the total displayed by a server preview.
    expected_total: Decimal = Field(gt=0, max_digits=12, decimal_places=2)

    @model_validator(mode="after")
    def unique_variants(self):
        if len({i.variant_id for i in self.items}) != len(self.items):
            raise ValueError("Combine duplicate variants before checkout.")
        return self


class OrderSummary(BaseModel):
    id: UUID
    order_number: str
    order_status: str
    payment_status: str
    payment_method: Literal["online", "cod"]
    subtotal: Decimal
    discount: Decimal
    shipping: Decimal
    cod_fee: Decimal
    tax: Decimal
    grand_total: Decimal
    currency: Literal["INR"]
    placed_at: datetime
    expires_at: datetime | None = None
    reconciliation_required: bool = False
