"""Authentication endpoint validation tests."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_signup_rejects_invalid_email():
    response = client.post(
        "/api/v1/auth/signup",
        json={
            "email": "not-an-email",
            "password": "StrongPassword123",
        },
    )
    assert response.status_code == 422


def test_signup_rejects_short_password():
    response = client.post(
        "/api/v1/auth/signup",
        json={
            "email": "customer@example.com",
            "password": "short",
        },
    )
    assert response.status_code == 422


def test_login_rejects_invalid_email():
    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "not-an-email",
            "password": "SomePassword123",
        },
    )
    assert response.status_code == 422


def test_login_rejects_missing_password():
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "customer@example.com"},
    )
    assert response.status_code == 422


from types import SimpleNamespace

from app.services.auth import AuthService
from app.schemas.auth import SignupRequest, LoginRequest


def test_signup_success_with_mocked_supabase(monkeypatch):
    fake_user = SimpleNamespace(id="test-user-123")
    fake_response = SimpleNamespace(user=fake_user, session=None)
    fake_client = SimpleNamespace(
        auth=SimpleNamespace(
            sign_up=lambda credentials: fake_response
        )
    )

    monkeypatch.setattr(
        AuthService,
        "_auth_client",
        staticmethod(lambda: fake_client),
    )
    monkeypatch.setattr(
        AuthService,
        "_create_profile",
        staticmethod(lambda user_id, full_name, phone: "Cust_999"),
    )

    request = SignupRequest(
        email="customer@example.com",
        password="StrongPassword123",
        full_name="Test Customer",
        phone="9876543210",
    )

    result = AuthService.signup(request)

    assert result["customer_id"] is None
    assert result["email_confirmation_required"] is True
    assert "check your email" in result["message"]


def test_login_success_with_mocked_supabase(monkeypatch):
    fake_user = SimpleNamespace(
        id="test-user-123",
        email="customer@example.com",
        user_metadata={"full_name": "Test Customer"},
    )
    fake_session = SimpleNamespace(
        access_token="fake-access-token",
        refresh_token="fake-refresh-token",
        expires_in=3600,
    )
    fake_response = SimpleNamespace(user=fake_user, session=fake_session)
    fake_client = SimpleNamespace(
        auth=SimpleNamespace(
            sign_in_with_password=lambda credentials: fake_response
        )
    )

    monkeypatch.setattr(
        AuthService,
        "_get_profile",
        staticmethod(
            lambda user_id: {
                "id": user_id,
                "customer_id": "Cust_999",
                "admin_id": None,
                "email": "customer@example.com",
                "full_name": "Test Customer",
                "phone": None,
                "role": "customer",
                "avatar_url": None,
            }
        ),
    )

    monkeypatch.setattr(
        AuthService,
        "_auth_client",
        staticmethod(lambda: fake_client),
    )
    monkeypatch.setattr(
        AuthService,
        "_create_profile",
        staticmethod(lambda user_id, full_name, phone: "Cust_999"),
    )

    request = LoginRequest(
        email="customer@example.com",
        password="StrongPassword123",
    )

    result = AuthService.login(request)

    assert result["access_token"] == "fake-access-token"
    assert result["refresh_token"] == "fake-refresh-token"
    assert result["user"]["customer_id"] == "Cust_999"
    assert result["user"]["role"] == "customer"
    assert result["user"]["full_name"] == "Test Customer"


from fastapi import HTTPException


def test_signup_handles_supabase_auth_failure(monkeypatch):
    def fail_signup(credentials):
        raise RuntimeError("Simulated provider failure")

    fake_client = SimpleNamespace(
        auth=SimpleNamespace(sign_up=fail_signup)
    )
    monkeypatch.setattr(
        AuthService,
        "_auth_client",
        staticmethod(lambda: fake_client),
    )

    request = SignupRequest(
        email="customer@example.com",
        password="StrongPassword123",
    )

    try:
        AuthService.signup(request)
        assert False, "Expected signup to fail"
    except HTTPException as exc:
        assert exc.status_code == 400
        assert exc.detail == "Unable to create an account with those details."


def test_signup_reports_profile_setup_failure(monkeypatch):
    fake_user = SimpleNamespace(id="test-user-123")
    fake_response = SimpleNamespace(user=fake_user, session=SimpleNamespace(access_token="mock-token"))
    fake_client = SimpleNamespace(
        auth=SimpleNamespace(
            sign_up=lambda credentials: fake_response
        )
    )

    def fail_profile(user_id, full_name, phone):
        raise HTTPException(
            status_code=503,
            detail="Customer profile service is unavailable.",
        )

    monkeypatch.setattr(
        AuthService,
        "_auth_client",
        staticmethod(lambda: fake_client),
    )
    monkeypatch.setattr(
        AuthService,
        "_create_profile",
        staticmethod(fail_profile),
    )

    request = SignupRequest(
        email="customer@example.com",
        password="StrongPassword123",
    )

    try:
        AuthService.signup(request)
        assert False, "Expected profile setup to fail"
    except HTTPException as exc:
        assert exc.status_code == 503


def test_login_reports_profile_setup_failure(monkeypatch):
    fake_user = SimpleNamespace(
        id="test-user-123",
        email="customer@example.com",
        user_metadata={},
    )
    fake_session = SimpleNamespace(
        access_token="fake-access-token",
        refresh_token="fake-refresh-token",
        expires_in=3600,
    )
    fake_response = SimpleNamespace(
        user=fake_user,
        session=fake_session,
    )
    fake_client = SimpleNamespace(
        auth=SimpleNamespace(
            sign_in_with_password=lambda credentials: fake_response
        )
    )

    def fail_profile(user_id, full_name, phone):
        raise HTTPException(
            status_code=503,
            detail="Customer profile service is unavailable.",
        )

    monkeypatch.setattr(
        AuthService,
        "_auth_client",
        staticmethod(lambda: fake_client),
    )
    monkeypatch.setattr(
        AuthService,
        "_create_profile",
        staticmethod(fail_profile),
    )

    request = LoginRequest(
        email="customer@example.com",
        password="StrongPassword123",
    )

    try:
        AuthService.login(request)
        assert False, "Expected profile setup to fail"
    except HTTPException as exc:
        assert exc.status_code == 503
