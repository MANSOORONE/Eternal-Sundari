"""Offline regression tests for deferred profile creation; never call Supabase."""
import importlib.util
import sys
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException


class SignupRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sdk = ModuleType("supabase")
        sdk.Client = object
        sdk.create_client = Mock(side_effect=AssertionError("No network"))
        database = ModuleType("app.db.supabase")
        database.get_supabase_client = Mock(side_effect=AssertionError("No network"))
        schemas = ModuleType("app.schemas.auth")
        schemas.LoginRequest = schemas.SignupRequest = SimpleNamespace
        spec = importlib.util.spec_from_file_location(
            "auth_signup_offline", Path(__file__).parents[1] / "app/services/auth.py"
        )
        module = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {"supabase": sdk, "app.db.supabase": database, "app.schemas.auth": schemas}):
            spec.loader.exec_module(module)
        cls.service = module.AuthService

    def setUp(self):
        self.request = SimpleNamespace(email="test@example.com", password="mock-password", full_name="Test User", phone="1234567890")
        self.user = SimpleNamespace(id="user-test", email=self.request.email, user_metadata={"full_name":"Test User","phone":"1234567890","role":"admin"})
        self.session = SimpleNamespace(access_token="mock-access", refresh_token="mock-refresh", expires_in=3600)
        self.profile = {"customer_id":"Cust_999","role":"customer","full_name":"Test User"}

    def test_confirmation_and_obfuscated_identity_never_create_profile(self):
        for user in (self.user, SimpleNamespace(id="obfuscated", identities=[])):
            provider = SimpleNamespace(auth=SimpleNamespace(sign_up=lambda _: SimpleNamespace(user=user, session=None)))
            with patch.object(self.service,"_auth_client",return_value=provider), patch.object(self.service,"_create_profile") as create:
                result = self.service.signup(self.request)
                create.assert_not_called()
                self.assertIsNone(result["customer_id"])
                self.assertTrue(result["email_confirmation_required"])

    def test_configured_redirect_sent_to_provider(self):
        from app.core.config import settings
        provider = SimpleNamespace(auth=SimpleNamespace(sign_up=Mock(return_value=SimpleNamespace(user=self.user, session=None))))
        with patch.object(settings, "AUTH_EMAIL_REDIRECT_URL", "http://localhost:5173/auth-confirm.html"), patch.object(settings, "ENVIRONMENT", "development"), patch.object(self.service, "_auth_client", return_value=provider):
            self.service.signup(self.request)
            self.assertEqual(provider.auth.sign_up.call_args.args[0]["options"]["email_redirect_to"], "http://localhost:5173/auth-confirm.html")

    def test_production_refuses_local_redirect_before_provider(self):
        from app.core.config import settings
        with patch.object(settings, "AUTH_EMAIL_REDIRECT_URL", "http://localhost:5173/auth-confirm.html"), patch.object(settings, "ENVIRONMENT", "production"), patch.object(self.service, "_auth_client") as provider:
            with self.assertRaises(HTTPException) as ctx:
                self.service.signup(self.request)
            self.assertEqual(ctx.exception.status_code, 503)
            provider.assert_not_called()

    def test_signup_with_session_creates_profile(self):
        provider = SimpleNamespace(auth=SimpleNamespace(sign_up=lambda _: SimpleNamespace(user=self.user, session=self.session)))
        with patch.object(self.service,"_auth_client",return_value=provider), patch.object(self.service,"_create_profile",return_value="Cust_999") as create:
            result = self.service.signup(self.request)
            self.assertEqual(result["customer_id"],"Cust_999")
            self.assertFalse(result["email_confirmation_required"])
            create.assert_called_once_with("user-test","Test User","1234567890")

    def test_authenticated_login_completes_profile_without_metadata_role(self):
        provider = SimpleNamespace(auth=SimpleNamespace(sign_in_with_password=lambda _: SimpleNamespace(user=self.user,session=self.session)))
        with patch.object(self.service,"_auth_client",return_value=provider), patch.object(self.service,"_create_profile",return_value="Cust_999") as create, patch.object(self.service,"_get_profile",return_value=self.profile):
            result = self.service.login(self.request)
            create.assert_called_once_with("user-test","Test User","1234567890")
            self.assertEqual(result["user"]["role"],"customer")

    def test_invalid_password_still_fails_without_profile_write(self):
        provider = SimpleNamespace(auth=SimpleNamespace(sign_in_with_password=Mock(side_effect=RuntimeError("invalid"))))
        with patch.object(self.service,"_auth_client",return_value=provider), patch.object(self.service,"_create_profile") as create:
            with self.assertRaises(HTTPException) as ctx: self.service.login(self.request)
            self.assertEqual(ctx.exception.status_code,401)
            create.assert_not_called()

if __name__ == "__main__":
    unittest.main()
