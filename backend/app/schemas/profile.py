"""Customer profile request and response schemas."""

from pydantic import BaseModel, ConfigDict, Field


class CustomerProfileUpdate(BaseModel):
    """Fields a signed-in user is allowed to change on their own profile."""

    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=30)


class CustomerProfileResponse(BaseModel):
    id: str
    email: str
    customer_id: str | None = None
    full_name: str | None = None
    phone: str | None = None
    avatar_url: str | None = None
    role: str
