"""Alternative sign-in inputs. Never accept roles or customer IDs from the browser."""
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, model_validator


class OtpDestination(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr | None = None
    phone: str | None = Field(default=None, pattern=r"^\+[1-9][0-9]{7,14}$")

    @model_validator(mode="after")
    def single_destination(self):
        if (self.email is None) == (self.phone is None):
            raise ValueError("Supply exactly one email or phone.")
        return self


class OtpVerify(OtpDestination):
    token: SecretStr = Field(min_length=6, max_length=10)


class GoogleSignIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id_token: SecretStr = Field(min_length=20, max_length=16000)
    nonce: SecretStr = Field(min_length=43, max_length=43)


class GoogleChallenge(BaseModel):
    nonce: str
    hashed_nonce: str
    expires_at: str
