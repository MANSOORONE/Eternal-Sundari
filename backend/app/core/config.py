from typing import List, Union
from urllib.parse import urlsplit
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Application Settings
    Centralizes all backend configuration and environment variables.
    Private credentials and keys are never logged or exposed via API.
    """
    PROJECT_NAME: str = "Eternal Sundari API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_STR: str = "/api/v1"
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # CORS Configuration - explicitly defined origins (no wildcards "*")
    CORS_ORIGINS: Union[str, List[str]] = [
        "http://localhost:5173",
        "http://localhost:4173"
    ]

    # Enable only after reviewed migrations 006–019 are verified in staging.
    PHASE1_SCHEMA_READY: bool = False
    # Independently gated until the additional RPC draft, security and providers are reviewed.
    PHASE1_COMMERCE_RPC_READY: bool = False
    PHASE1_AUTH_PROVIDERS_READY: bool = False
    PHASE1_ADMIN_READY: bool = False
    PHASE1_ORDER_RPC_READY: bool = False
    PHASE1_PAYMENT_TEST_READY: bool = False
    RAZORPAY_WEBHOOK_SECRET: str = ""
    RAZORPAY_TEST_ACCOUNT_ID: str = ""

    # Future integration placeholders (Phase 3 & beyond)
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    AUTH_EMAIL_REDIRECT_URL: str = ""
    SUPABASE_SECRET_KEY: str = ""
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    JWT_SECRET: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)

    @property
    def email_confirmation_redirect(self) -> str | None:
        """Only trusted server configuration controls the signup redirect."""
        url = self.AUTH_EMAIL_REDIRECT_URL.strip()
        if not url:
            return None
        parsed = urlsplit(url)
        if (not parsed.hostname or parsed.username or parsed.password or parsed.query
                or parsed.fragment or parsed.path != "/auth-confirm.html"):
            raise ValueError("Invalid AUTH_EMAIL_REDIRECT_URL")
        local = parsed.hostname in {"localhost", "127.0.0.1", "::1"}
        if local and self.ENVIRONMENT.lower() not in {"development", "test"}:
            raise ValueError("Local confirmation URL is restricted to development/test")
        if parsed.scheme != "https" and not (parsed.scheme == "http" and local):
            raise ValueError("Confirmation URL must use HTTPS outside localhost")
        return url

    @property
    def is_supabase_configured(self) -> bool:
        """Returns True if Supabase URL and Secret Key are provided and URL is valid."""
        url = self.SUPABASE_URL.strip() if self.SUPABASE_URL else ""
        key = self.SUPABASE_SECRET_KEY.strip() if self.SUPABASE_SECRET_KEY else ""
        return bool(url and key and (url.startswith("http://") or url.startswith("https://")))

    @property
    def is_production(self) -> bool:
        """Returns True if the running environment is production."""
        return self.ENVIRONMENT.lower() == "production"

    def validate_production_requirements(self) -> None:
        """Enforces that real Supabase configuration is present in production."""
        if self.is_production and not self.is_supabase_configured:
            raise RuntimeError(
                "CRITICAL CONFIGURATION ERROR: Production environment requires valid "
                "SUPABASE_URL and SUPABASE_SECRET_KEY. Local catalog fallback is strictly "
                "prohibited in production."
            )


settings = Settings()
