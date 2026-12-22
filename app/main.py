from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import Field

from app.db import (
    DuplicateEmailError,
    InvalidCredentialsError,
    UserDatabase,
    is_valid_email,
)
from app.models import (
    HistoryItem,
    LABS,
    ParsedMessage,
    ROOM_AVAIL_LABEL,
    ROOMS,
    SLOTS,
    SLOT_LABELS,
    SolutionResult,
    StrictModel,
    TEACHER_AVAIL_LABEL,
    TEACHERS,
    TimetableEntry,
    UnavailabilityState,
)
from app.parser import parse_message
from app.scheduler import solve_disruption
from app.security import (
    RateLimiter,
    SECURITY_HEADERS,
    SESSION_COOKIE_NAME,
    SecurityConfig,
    clear_session_cookie,
    client_ip,
    new_session_id,
    set_session_cookie,
    verify_access_code,
    verify_session_cookie,
)
from app.store import SessionState, SessionStore

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("classrescue")


class LoginRequest(StrictModel):
    access_code: Optional[str] = Field(default=None, min_length=1, max_length=128)
    email: Optional[str] = Field(default=None, min_length=3, max_length=254)
    password: Optional[str] = Field(default=None, min_length=1, max_length=128)


class SignupRequest(StrictModel):
    name: str = Field(..., min_length=1, max_length=80)
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    invite_code: str = Field(..., min_length=1, max_length=128)


class MessageRequest(StrictModel):
    message: str = Field(..., min_length=1, max_length=300)


class ApplyRequest(StrictModel):
    preview_id: str = Field(..., min_length=1, max_length=128)


class StateResponse(StrictModel):
    authenticated: bool = True
    version: int
    can_undo: bool
    ai_enabled: bool = False
    ai_model: str = "gemini-3.5-flash-lite"
    signed_in_user: str = "Coordinator"
    slots: list[str]
    slot_labels: dict[str, str]
    classes: list[str]
    teachers: list[str]
    rooms: list[str]
    labs: list[str]
    extra_availability: dict[str, dict[str, str]]
    timetable: list[TimetableEntry]
    unavailability: UnavailabilityState
    history: list[HistoryItem]
    last_notice_text: str


class PreviewResponse(StrictModel):
    preview_id: Optional[str] = None
    parsed: ParsedMessage
    solution: Optional[SolutionResult] = None
    base_version: int


def _load_security_config() -> SecurityConfig:
    access_code = os.getenv("ACCESS_CODE", "").strip()
    secret_key = os.getenv("SECRET_KEY", "").strip()
    if not access_code:
        raise RuntimeError("ACCESS_CODE environment variable is required.")
    if not secret_key:
        raise RuntimeError("SECRET_KEY environment variable is required.")
    raw_secure = os.getenv("COOKIE_SECURE", "true").strip().lower()
    cookie_secure = raw_secure not in ("false", "0", "no", "off")
    return SecurityConfig(
        access_code=access_code,
        secret_key=secret_key,
        cookie_secure=cookie_secure,
    )


def _serialize_state(state: SessionState) -> StateResponse:
    last_notice = ""
    if state.history:
        from app.notice import build_notice

        last_notice = build_notice(state.history[0].changes)
    ai_enabled = bool(os.getenv("GEMINI_API_KEY", "").strip())
    ai_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    return StateResponse(
        version=state.version,
        can_undo=len(state.undo_stack) > 0,
        ai_enabled=ai_enabled,
        ai_model=ai_model,
        signed_in_user=state.user_name or "Coordinator",
        slots=list(SLOTS),
        slot_labels=dict(SLOT_LABELS),
        classes=["SY-A", "SY-B"],
        teachers=list(TEACHERS),
        rooms=list(ROOMS),
        labs=list(LABS),
        extra_availability={
            "teachers": dict(TEACHER_AVAIL_LABEL),
            "rooms": dict(ROOM_AVAIL_LABEL),
        },
        timetable=state.timetable,
        unavailability=state.unavailability,
        history=state.history,
        last_notice_text=last_notice,
    )


def create_app() -> FastAPI:
    cfg = _load_security_config()
    store = SessionStore()
    user_db = UserDatabase()
    login_limiter = RateLimiter(max_requests=10, window_seconds=60)
    signup_limiter = RateLimiter(max_requests=10, window_seconds=60)
    message_limiter = RateLimiter(max_requests=30, window_seconds=60)

    # Disable Swagger / ReDoc / OpenAPI schema exposure
    app = FastAPI(
        title="ClassRescue",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.middleware("http")
    async def security_headers_middleware(request: Request, call_next):
        response = await call_next(request)
        for header, value in SECURITY_HEADERS.items():
            response.headers.setdefault(header, value)
        return response

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        # Log only exception type to avoid leaking secrets or user data
        logger.error("Unhandled error on %s: %s", request.url.path, type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content={"detail": "An internal error occurred. Please try again."},
        )

    def require_session(request: Request) -> str:
        token = request.cookies.get(SESSION_COOKIE_NAME)
        sid = verify_session_cookie(token, cfg.secret_key)
        if not sid or not store.exists(sid):
            raise HTTPException(status_code=401, detail="Authentication required.")
        return sid

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.post("/api/signup")
    async def signup(payload: SignupRequest, request: Request, response: Response):
        ip = client_ip(request)
        allowed, retry_after = signup_limiter.allow(ip)
        if not allowed:
            raise HTTPException(
                status_code=429,
                detail="Too many signup attempts. Please wait and try again.",
                headers={"Retry-After": str(retry_after)},
            )
        clean_name = payload.name.strip()
        if not clean_name:
            raise HTTPException(status_code=400, detail="Full name is required.")
        if not is_valid_email(payload.email):
            raise HTTPException(status_code=400, detail="Please enter a valid email address.")
        if payload.password != payload.confirm_password:
            raise HTTPException(status_code=400, detail="Passwords do not match.")
        if not verify_access_code(payload.invite_code, cfg.access_code):
            raise HTTPException(status_code=403, detail="Invalid invite code.")

        try:
            user = user_db.create_user(clean_name, payload.email, payload.password)
        except DuplicateEmailError:
            raise HTTPException(
                status_code=409, detail="An account with this email already exists."
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        sid = new_session_id()
        store.create_session(sid, user_name=user.name, user_email=user.email)
        set_session_cookie(response, sid, cfg, request=request)
        return {"authenticated": True, "user": {"name": user.name, "email": user.email}}

    @app.post("/api/login")
    async def login(payload: LoginRequest, request: Request, response: Response):
        ip = client_ip(request)
        allowed, retry_after = login_limiter.allow(ip)
        if not allowed:
            raise HTTPException(
                status_code=429,
                detail="Too many login attempts. Please wait and try again.",
                headers={"Retry-After": str(retry_after)},
            )

        has_code = payload.access_code is not None
        has_email_pw = payload.email is not None or payload.password is not None

        if has_code and has_email_pw:
            raise HTTPException(
                status_code=400,
                detail="Use either email and password or access code, not both.",
            )

        if has_code:
            if not verify_access_code(payload.access_code or "", cfg.access_code):
                raise HTTPException(status_code=401, detail="Invalid access code.")
            sid = new_session_id()
            store.create_session(sid, user_name="Coordinator", user_email=None)
            set_session_cookie(response, sid, cfg, request=request)
            return {"authenticated": True, "user": {"name": "Coordinator", "email": None}}

        if not payload.email or not payload.password:
            raise HTTPException(
                status_code=400,
                detail="Enter your email and password, or use an access code.",
            )

        try:
            user = user_db.authenticate_user(payload.email, payload.password)
        except InvalidCredentialsError:
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        sid = new_session_id()
        store.create_session(sid, user_name=user.name, user_email=user.email)
        set_session_cookie(response, sid, cfg, request=request)
        return {"authenticated": True, "user": {"name": user.name, "email": user.email}}

    @app.post("/api/logout")
    async def logout(request: Request, response: Response):
        token = request.cookies.get(SESSION_COOKIE_NAME)
        sid = verify_session_cookie(token, cfg.secret_key)
        if sid:
            store.delete_session(sid)
        clear_session_cookie(response, cfg, request=request)
        return {"authenticated": False}

    @app.get("/api/state", response_model=StateResponse)
    async def get_state(session_id: str = Depends(require_session)):
        state = store.get_or_create(session_id)
        return _serialize_state(state)

    @app.post("/api/message", response_model=PreviewResponse)
    async def submit_message(
        payload: MessageRequest,
        request: Request,
        session_id: str = Depends(require_session),
    ):
        ip = client_ip(request)
        allowed, retry_after = message_limiter.allow(f"{ip}:{session_id}")
        if not allowed:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please slow down and try again.",
                headers={"Retry-After": str(retry_after)},
            )
        cleaned = payload.message.strip()
        if not cleaned:
            raise HTTPException(status_code=400, detail="Message cannot be empty.")

        state = store.get_or_create(session_id)
        parsed = await parse_message(cleaned)

        if parsed.intent != "disruption" or not parsed.events:
            return PreviewResponse(
                preview_id=None,
                parsed=parsed,
                solution=None,
                base_version=state.version,
            )

        solution = solve_disruption(state.timetable, state.unavailability, parsed.events)
        preview = store.create_preview(session_id, cleaned, parsed, solution)

        return PreviewResponse(
            preview_id=preview.preview_id,
            parsed=parsed,
            solution=solution,
            base_version=preview.base_version,
        )

    @app.post("/api/apply", response_model=StateResponse)
    async def apply_change(
        payload: ApplyRequest,
        session_id: str = Depends(require_session),
    ):
        ok, err, state = store.apply_preview(session_id, payload.preview_id)
        if not ok:
            raise HTTPException(status_code=409, detail=err)
        return _serialize_state(state)

    @app.post("/api/undo", response_model=StateResponse)
    async def undo_change(session_id: str = Depends(require_session)):
        ok, state = store.undo(session_id)
        if not ok:
            raise HTTPException(status_code=400, detail="Nothing to undo.")
        return _serialize_state(state)

    @app.post("/api/reset", response_model=StateResponse)
    async def reset_state(session_id: str = Depends(require_session)):
        state = store.reset(session_id)
        return _serialize_state(state)

    # Serve built React frontend if present
    dist_dir = Path(__file__).resolve().parent.parent / "frontend" / "dist"
    assets_dir = dist_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path in ("api", "docs", "redoc", "openapi.json"):
            raise HTTPException(status_code=404, detail="Not found.")
        if dist_dir.is_dir():
            target = (dist_dir / full_path).resolve()
            if (
                full_path
                and target.is_file()
                and dist_dir.resolve() in target.parents
            ):
                return FileResponse(str(target))
            index = dist_dir / "index.html"
            if index.is_file():
                return FileResponse(str(index))
        return JSONResponse(
            status_code=200,
            content={"message": "ClassRescue API is running. Build frontend/dist to serve UI."},
        )

    return app


app = create_app()
