from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from collections import deque
from dataclasses import dataclass

from fastapi import Request, Response

SESSION_COOKIE_NAME = "classrescue_session"
SESSION_TTL_SECONDS = 60 * 60 * 12  # 12 hours


@dataclass(frozen=True)
class SecurityConfig:
    access_code: str
    secret_key: str
    cookie_secure: bool


def verify_access_code(candidate: str, expected: str) -> bool:
    return hmac.compare_digest(candidate.encode("utf-8"), expected.encode("utf-8"))


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + pad)


def sign_session_cookie(session_id: str, secret_key: str) -> str:
    payload = {
        "sid": session_id,
        "exp": int(time.time()) + SESSION_TTL_SECONDS,
    }
    raw = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(secret_key.encode("utf-8"), raw.encode("ascii"), hashlib.sha256).digest()
    return f"{raw}.{_b64url_encode(sig)}"


def verify_session_cookie(token: str | None, secret_key: str) -> str | None:
    if not token or "." not in token:
        return None
    try:
        raw, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            secret_key.encode("utf-8"), raw.encode("ascii"), hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(provided_sig, expected_sig):
            return None
        payload = json.loads(_b64url_decode(raw).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        sid = payload.get("sid")
        if not isinstance(sid, str) or len(sid) < 16 or len(sid) > 128:
            return None
        return sid
    except Exception:
        return None


def new_session_id() -> str:
    return secrets.token_urlsafe(24)


LOCALHOST_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


def is_localhost_request(request: Request) -> bool:
    host = (request.url.hostname or "").lower()
    return host in LOCALHOST_HOSTS


def set_session_cookie(
    response: Response, session_id: str, cfg: SecurityConfig, request: Request | None = None
) -> None:
    token = sign_session_cookie(session_id, cfg.secret_key)
    # Only allow turning off Secure cookie on localhost hosts.
    if cfg.cookie_secure:
        secure = True
    elif request is not None:
        secure = not is_localhost_request(request)
    else:
        secure = True
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        secure=secure,
        samesite="strict",
        path="/",
    )


def clear_session_cookie(
    response: Response, cfg: SecurityConfig, request: Request | None = None
) -> None:
    if cfg.cookie_secure:
        secure = True
    elif request is not None:
        secure = not is_localhost_request(request)
    else:
        secure = True
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=secure,
        samesite="strict",
    )


class RateLimiter:
    """Simple in-memory sliding-window rate limiter keyed by client IP."""

    def __init__(self, max_requests: int, window_seconds: int, max_keys: int = 2000) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.max_keys = max_keys
        self._buckets: dict[str, deque[float]] = {}

    def allow(self, key: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds

        if len(self._buckets) > self.max_keys:
            # Drop expired buckets first
            expired = [k for k, q in self._buckets.items() if not q or q[-1] < cutoff]
            for k in expired:
                del self._buckets[k]
            if len(self._buckets) > self.max_keys:
                self._buckets.clear()

        q = self._buckets.setdefault(key, deque())
        while q and q[0] < cutoff:
            q.popleft()

        if len(q) >= self.max_requests:
            retry_after = max(1, int(self.window_seconds - (now - q[0])))
            return False, retry_after

        q.append(now)
        return True, 0


def client_ip(request: Request) -> str:
    # Single-container deployment: prefer direct socket client address.
    return request.client.host if request.client else "unknown"


SECURITY_HEADERS: dict[str, str] = {
    "Content-Security-Policy": (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; "
        "font-src 'self'; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    ),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}
