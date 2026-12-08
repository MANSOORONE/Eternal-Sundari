"""Request and response schemas for customer authentication."""
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=30)


class SignupResponse(BaseModel):
    message: str
    customer_id: str | None = None
    email_confirmation_required: bool


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    customer_id: str | None = None
    full_name: str | None = None
    role: str = "customer"


class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int | None = None
    user: UserResponse


class CurrentUserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: EmailStr
    customer_id: str | None = None
    admin_id: str | None = None
    full_name: str | None = None
    phone: str | None = None
    role: str
    avatar_url: str | None = None
