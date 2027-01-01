"""What differs when Vercel runs the API instead of a server of our own."""

import os

from fastapi import Request


def on_vercel() -> bool:
    """Vercel sets this in every build and function."""
    return bool(os.getenv("VERCEL"))


def client_address(request: Request) -> str:
    """
    Where a request comes from.

    On Vercel the connection is from its proxy, which names the client in a header
    that it overwrites. Anywhere else, anyone could write that header.
    """
    if on_vercel():
        return request.headers.get("x-vercel-forwarded-for", "")
    return request.client.host if request.client else ""


def web_address() -> str:
    """Where people open SpecForge, without a slash at the end."""
    if address := os.getenv("WEB_URL"):
        return address.rstrip("/")
    if domain := os.getenv("VERCEL_PROJECT_PRODUCTION_URL"):
        return f"https://{domain}"
    return "http://localhost:3000"
