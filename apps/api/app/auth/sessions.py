"""Sessions: the tokens a browser signs in with, which end when the password changes."""

import hashlib
import hmac
from typing import Any

from ..models import User
from .jwt import create_access_token, create_refresh_token, get_secret_key


def _password_mark(user: User) -> str:
    """Differs for every password set, and tells nothing about it without the secret key."""
    key = get_secret_key().encode()
    return hmac.new(key, user.hashed_password.encode(), hashlib.sha256).hexdigest()[:16]


def create_session(user: User) -> tuple[str, str]:
    """Create an access token and a refresh token."""
    data = {"sub": user.id, "email": user.email, "pwd": _password_mark(user)}
    return create_access_token(data), create_refresh_token(data)


def is_current(payload: dict[str, Any], user: User) -> bool:
    """Whether the token was issued for the password the user has now."""
    return hmac.compare_digest(str(payload.get("pwd", "")), _password_mark(user))
