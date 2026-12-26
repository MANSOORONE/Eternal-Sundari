"""Cart and wishlist accept identities and quantities only, never prices or owners."""
from uuid import UUID
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator


class CartLine(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: UUID
    variant_id: UUID
    quantity: int = Field(strict=True, ge=1, le=99)


class WishlistLine(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: UUID
    variant_id: UUID | None = None


class CartReplace(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(strict=True, ge=0, le=9223372036854775807)
    items: list[CartLine] = Field(max_length=100)

    @model_validator(mode="after")
    def unique_items(self):
        if len({(i.product_id, i.variant_id) for i in self.items}) != len(self.items):
            raise ValueError("Duplicate cart item")
        return self


class WishlistReplace(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(strict=True, ge=0, le=9223372036854775807)
    items: list[WishlistLine] = Field(max_length=100)

    @model_validator(mode="after")
    def unique_items(self):
        if len({(i.product_id, i.variant_id) for i in self.items}) != len(self.items):
            raise ValueError("Duplicate wishlist item")
        return self


class CommerceSnapshot(BaseModel):
    cart: CartReplace
    wishlist: WishlistReplace


class GuestSessionResponse(BaseModel):
    guest_token: str
    expires_at: str
