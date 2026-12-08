"""Focused regression tests for saved-address request validation."""
import pytest
from pydantic import ValidationError
from app.schemas.customer_address import AddressCreate, AddressUpdate

BASE = {
    "label": "Home", "full_name": " Test Customer ", "phone": "9876543210",
    "address_line1": " 12 Main Road ", "locality": " Central ", "city": " Hyderabad ",
    "state": " Telangana ", "postal_code": "500001",
}


def test_create_trims_fields_and_accepts_valid_address():
    address = AddressCreate(**BASE)
    assert address.full_name == "Test Customer"
    assert address.address_line1 == "12 Main Road"
    assert address.city == "Hyderabad"


def test_create_rejects_invalid_indian_pin_code():
    with pytest.raises(ValidationError):
        AddressCreate(**{**BASE, "postal_code": "12AB"})


def test_patch_accepts_one_field_only():
    update = AddressUpdate(city=" Bengaluru ")
    assert update.model_dump(exclude_unset=True) == {"city": "Bengaluru"}


def test_patch_rejects_unknown_or_privileged_fields():
    with pytest.raises(ValidationError):
        AddressUpdate(customer_id="another-customer")  # type: ignore[call-arg]


def test_patch_rejects_blank_required_field():
    with pytest.raises(ValidationError):
        AddressUpdate(full_name="   ")


def test_patch_allows_clearing_optional_fields():
    update = AddressUpdate(address_line2="", landmark="")
    assert update.address_line2 is None
    assert update.landmark is None
