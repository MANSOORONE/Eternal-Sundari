"""Validated request/response schemas for a customer's saved addresses."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

AddressLabel = Literal["Home", "Work", "Other"]


class AddressFields(BaseModel):
    label: AddressLabel = "Home"
    full_name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=7, max_length=30)
    address_line1: str = Field(min_length=1, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    locality: str = Field(min_length=1, max_length=120)
    landmark: str | None = Field(default=None, max_length=120)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(min_length=1, max_length=100)
    postal_code: str = Field(pattern=r"^[0-9]{6}$")
    is_default: bool = False

    @field_validator("full_name", "phone", "address_line1", "locality", "city", "state")
    @classmethod
    def trim_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank.")
        return value

    @field_validator("address_line2", "landmark")
    @classmethod
    def trim_optional(cls, value: str | None) -> str | None:
        value = value.strip() if value else None
        return value or None


class AddressCreate(AddressFields):
    pass


class AddressUpdate(BaseModel):
    """PATCH schema: every field is optional; omitted fields remain unchanged."""
    model_config = ConfigDict(extra="forbid")
    label: AddressLabel | None = None
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    address_line1: str | None = Field(default=None, min_length=1, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    locality: str | None = Field(default=None, min_length=1, max_length=120)
    landmark: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, min_length=1, max_length=100)
    state: str | None = Field(default=None, min_length=1, max_length=100)
    postal_code: str | None = Field(default=None, pattern=r"^[0-9]{6}$")
    is_default: bool | None = None

    @field_validator("full_name", "phone", "address_line1", "locality", "city", "state")
    @classmethod
    def trim_required_when_provided(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("This field cannot be null.")
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank.")
        return value

    @field_validator("label", "postal_code")
    @classmethod
    def required_patch_fields_cannot_be_null(cls, value):
        if value is None:
            raise ValueError("This field cannot be null.")
        return value

    @field_validator("is_default")
    @classmethod
    def default_flag_cannot_be_null(cls, value):
        if value is None:
            raise ValueError("This field cannot be null.")
        return value

    @field_validator("address_line2", "landmark")
    @classmethod
    def trim_optional(cls, value: str | None) -> str | None:
        value = value.strip() if value else None
        return value or None


class AddressResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    customer_id: str
    label: AddressLabel
    full_name: str
    phone: str
    address_line1: str
    address_line2: str | None = None
    locality: str
    landmark: str | None = None
    city: str
    state: str
    postal_code: str
    is_default: bool
    created_at: str | None = None
    updated_at: str | None = None
