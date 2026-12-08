"""Authentication endpoints for Eternal Sundari customers."""
from fastapi import APIRouter, Depends, status

from app.api.dependencies import get_current_user
from app.schemas.auth import (
    CurrentUserResponse, LoginRequest, LoginResponse, SignupRequest, SignupResponse,
)
from app.services.auth import AuthService

router = APIRouter(prefix="/auth")


@router.post("/signup", response_model=SignupResponse, status_code=status.HTTP_201_CREATED,
             summary="Register a customer")
def signup(request: SignupRequest) -> SignupResponse:
    return SignupResponse(**AuthService.signup(request))


@router.post("/login", response_model=LoginResponse, summary="Log in a customer")
def login(request: LoginRequest) -> LoginResponse:
    return LoginResponse(**AuthService.login(request))


@router.get("/me", response_model=CurrentUserResponse, summary="Get current user")
def me(current_user: dict = Depends(get_current_user)) -> CurrentUserResponse:
    return CurrentUserResponse(**current_user)
