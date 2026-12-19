import re
from datetime import datetime, timedelta
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.audit_logger import log_user_event
from backend.app.core.auth import (
    clear_session_cookie,
    create_user_session,
    extract_session_token,
    get_current_user,
    serialize_user,
    set_session_cookie,
)
from backend.app.core.config import settings
from backend.app.core.database import OAuthState, User, UserSession, get_db
from backend.app.core.rate_limiter import SlidingWindowRateLimiter
from backend.app.core.security import (
    generate_oauth_state,
    generate_pkce_pair,
    hash_password,
    hash_session_token,
    needs_rehash,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

# Dedicated brute-force limiter for auth endpoints
auth_rate_limiter = SlidingWindowRateLimiter()

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=1, max_length=150)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _validate_email(email: str) -> str:
    norm = _normalize_email(email)
    if not _EMAIL_RE.match(norm):
        raise HTTPException(status_code=422, detail="Please enter a valid email address.")
    return norm


def _resolve_frontend_base() -> str:
    base = (settings.FRONTEND_URL or "").strip().rstrip("/")
    return base if base else ""


def _redirect_with_error(message: str) -> RedirectResponse:
    base = _resolve_frontend_base()
    qs = urlencode({"auth_error": message})
    target = f"{base}/?{qs}" if base else f"/?{qs}"
    return RedirectResponse(url=target, status_code=302)


async def _determine_initial_role(db: AsyncSession, email: str) -> str:
    if settings.ADMIN_EMAIL and _normalize_email(settings.ADMIN_EMAIL) == email:
        return "admin"
    total_users = (await db.execute(select(func.count(User.id)))).scalar() or 0
    return "admin" if total_users == 0 else "user"


@router.get("/providers")
async def get_auth_providers():
    return {
        "local_enabled": True,
        "google_enabled": settings.google_oauth_enabled,
        "auth_required": settings.AUTH_REQUIRED,
        "demo_mode": settings.DEMO_MODE,
    }


@router.post("/register")
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    auth_rate_limiter.check(request, custom_limit=settings.AUTH_RATE_LIMIT_PER_MINUTE)

    email = _validate_email(payload.email)
    full_name = payload.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=422, detail="Full name is required.")
    if len(payload.password) < 8:
        raise HTTPException(status_code=422, detail="Password must be at least 8 characters long.")

    existing = (await db.execute(select(User).where(User.email == email))).scalars().first()
    if existing:
        await log_user_event(
            db,
            request,
            event_type="register_failed",
            user_email=email,
            resource_type="user",
            status_code=409,
            details={"reason": "email_exists"},
        )
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    role = await _determine_initial_role(db, email)
    user = User(
        email=email,
        full_name=full_name,
        password_hash=hash_password(payload.password),
        auth_provider="local",
        role=role,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    _, raw_token = await create_user_session(db, user, request)
    set_session_cookie(response, raw_token)

    await log_user_event(
        db,
        request,
        event_type="register",
        user=user,
        resource_type="user",
        resource_id=user.id,
        status_code=201,
        details={"auth_provider": "local", "role": user.role},
    )

    return {"user": serialize_user(user)}


@router.post("/login")
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    auth_rate_limiter.check(request, custom_limit=settings.AUTH_RATE_LIMIT_PER_MINUTE)

    email = _validate_email(payload.email)
    user = (await db.execute(select(User).where(User.email == email))).scalars().first()

    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        reason = "user_not_found" if not user else ("no_local_password" if not user.password_hash else "bad_password")
        await log_user_event(
            db,
            request,
            event_type="login_failed",
            user=user,
            user_email=email,
            resource_type="session",
            status_code=401,
            details={"reason": reason},
        )
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if not user.is_active:
        await log_user_event(
            db,
            request,
            event_type="login_failed",
            user=user,
            resource_type="session",
            status_code=403,
            details={"reason": "account_disabled"},
        )
        raise HTTPException(status_code=403, detail="This account has been disabled.")

    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)
        await db.commit()

    session_obj, raw_token = await create_user_session(db, user, request)
    set_session_cookie(response, raw_token)

    await log_user_event(
        db,
        request,
        event_type="login_success",
        user=user,
        resource_type="session",
        resource_id=session_obj.id,
        status_code=200,
        details={"auth_provider": "local"},
    )

    return {"user": serialize_user(user)}


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    raw_token = extract_session_token(request)
    if raw_token:
        token_hash = hash_session_token(raw_token)
        await db.execute(
            update(UserSession)
            .where(UserSession.token_hash == token_hash, UserSession.revoked_at.is_(None))
            .values(revoked_at=datetime.utcnow())
        )
        await db.commit()

    clear_session_cookie(response)
    if current_user:
        await log_user_event(
            db,
            request,
            event_type="logout",
            user=current_user,
            resource_type="session",
            status_code=200,
        )

    return {"status": "signed_out"}


@router.post("/logout-all")
async def logout_all(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    if not current_user:
        clear_session_cookie(response)
        return {"status": "signed_out", "revoked_sessions": 0}

    result = await db.execute(
        update(UserSession)
        .where(UserSession.user_id == current_user.id, UserSession.revoked_at.is_(None))
        .values(revoked_at=datetime.utcnow())
    )
    await db.commit()
    clear_session_cookie(response)

    await log_user_event(
        db,
        request,
        event_type="logout_all",
        user=current_user,
        resource_type="session",
        status_code=200,
        details={"revoked_sessions": result.rowcount or 0},
    )

    return {"status": "signed_out", "revoked_sessions": result.rowcount or 0}


@router.get("/me")
async def get_me(
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    if not current_user:
        return {
            "authenticated": False,
            "user": None,
            "google_enabled": settings.google_oauth_enabled,
            "auth_required": settings.AUTH_REQUIRED,
        }

    active_sessions = (
        await db.execute(
            select(func.count(UserSession.id)).where(
                UserSession.user_id == current_user.id,
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > datetime.utcnow(),
            )
        )
    ).scalar() or 0

    return {
        "authenticated": True,
        "user": serialize_user(current_user),
        "active_sessions": active_sessions,
        "google_enabled": settings.google_oauth_enabled,
        "auth_required": settings.AUTH_REQUIRED,
    }


@router.get("/google/start")
async def google_oauth_start(db: AsyncSession = Depends(get_db)):
    if not settings.google_oauth_enabled:
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is not configured on this server. Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in .env.",
        )

    now = datetime.utcnow()
    # Clean up expired OAuth states
    await db.execute(delete(OAuthState).where(OAuthState.expires_at < now))

    state = generate_oauth_state()
    code_verifier, code_challenge = generate_pkce_pair()
    oauth_state = OAuthState(
        state=state,
        code_verifier=code_verifier,
        created_at=now,
        expires_at=now + timedelta(minutes=10),
    )
    db.add(oauth_state)
    await db.commit()

    params = {
        "client_id": settings.GOOGLE_OAUTH_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_OAUTH_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }
    return RedirectResponse(url=f"{GOOGLE_AUTH_URL}?{urlencode(params)}", status_code=302)


@router.get("/google/callback")
async def google_oauth_callback(
    request: Request,
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    if not settings.google_oauth_enabled:
        return _redirect_with_error("Google OAuth is not configured on this server.")

    if error:
        await log_user_event(
            db,
            request,
            event_type="google_login_failed",
            resource_type="session",
            status_code=401,
            details={"reason": f"provider_error:{error}"},
        )
        return _redirect_with_error("Google sign-in was cancelled or denied.")

    if not code or not state:
        await log_user_event(
            db,
            request,
            event_type="google_login_failed",
            resource_type="session",
            status_code=400,
            details={"reason": "missing_code_or_state"},
        )
        return _redirect_with_error("Invalid Google sign-in response.")

    # Look up and consume state immediately to prevent replay/CSRF attacks
    oauth_state = await db.get(OAuthState, state)
    if not oauth_state or oauth_state.expires_at < datetime.utcnow():
        if oauth_state:
            await db.delete(oauth_state)
            await db.commit()
        await log_user_event(
            db,
            request,
            event_type="google_login_failed",
            resource_type="session",
            status_code=400,
            details={"reason": "invalid_or_expired_state"},
        )
        return _redirect_with_error("Google sign-in session expired. Please try again.")

    code_verifier = oauth_state.code_verifier
    await db.delete(oauth_state)
    await db.commit()

    # Exchange authorization code for tokens and fetch verified userinfo
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            token_res = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "client_id": settings.GOOGLE_OAUTH_CLIENT_ID,
                    "client_secret": settings.GOOGLE_OAUTH_CLIENT_SECRET,
                    "code": code,
                    "code_verifier": code_verifier,
                    "grant_type": "authorization_code",
                    "redirect_uri": settings.GOOGLE_OAUTH_REDIRECT_URI,
                },
            )
            if token_res.status_code != 200:
                raise ValueError(f"Token exchange failed with status {token_res.status_code}")

            token_data = token_res.json()
            access_token = token_data.get("access_token")
            if not access_token:
                raise ValueError("Missing access_token in Google response")

            userinfo_res = await client.get(
                GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if userinfo_res.status_code != 200:
                raise ValueError(f"Userinfo fetch failed with status {userinfo_res.status_code}")
            profile = userinfo_res.json()
    except Exception as exc:
        await log_user_event(
            db,
            request,
            event_type="google_login_failed",
            resource_type="session",
            status_code=502,
            details={"reason": "oauth_exchange_error", "error": str(exc)[:200]},
        )
        return _redirect_with_error("Unable to verify your Google account. Please try again.")

    google_sub = profile.get("sub")
    email = _normalize_email(profile.get("email") or "")
    email_verified = bool(profile.get("email_verified"))
    full_name = (profile.get("name") or email.split("@")[0] or "Google User").strip()[:150]
    avatar_url = profile.get("picture")

    if not google_sub or not email or not email_verified:
        await log_user_event(
            db,
            request,
            event_type="google_login_failed",
            user_email=email or None,
            resource_type="session",
            status_code=403,
            details={"reason": "unverified_or_incomplete_profile"},
        )
        return _redirect_with_error("Your Google account must have a verified email address.")

    # Find existing user by google_sub first, then by verified email to link account
    user = (await db.execute(select(User).where(User.google_sub == google_sub))).scalars().first()
    if not user:
        user = (await db.execute(select(User).where(User.email == email))).scalars().first()
        if user:
            user.google_sub = google_sub
            if user.auth_provider == "local":
                user.auth_provider = "both"
            if not user.avatar_url and avatar_url:
                user.avatar_url = avatar_url
            if not user.full_name and full_name:
                user.full_name = full_name
            await db.commit()
            await db.refresh(user)
        else:
            role = await _determine_initial_role(db, email)
            user = User(
                email=email,
                full_name=full_name,
                avatar_url=avatar_url,
                password_hash=None,
                auth_provider="google",
                google_sub=google_sub,
                role=role,
                is_active=True,
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)
    else:
        changed = False
        if avatar_url and user.avatar_url != avatar_url:
            user.avatar_url = avatar_url
            changed = True
        if settings.ADMIN_EMAIL and _normalize_email(settings.ADMIN_EMAIL) == email and user.role != "admin":
            user.role = "admin"
            changed = True
        if changed:
            await db.commit()
            await db.refresh(user)

    if not user.is_active:
        await log_user_event(
            db,
            request,
            event_type="google_login_failed",
            user=user,
            resource_type="session",
            status_code=403,
            details={"reason": "account_disabled"},
        )
        return _redirect_with_error("This account has been disabled.")

    session_obj, raw_token = await create_user_session(db, user, request)
    await log_user_event(
        db,
        request,
        event_type="google_login_success",
        user=user,
        resource_type="session",
        resource_id=session_obj.id,
        status_code=200,
        details={"auth_provider": "google"},
    )

    frontend_base = _resolve_frontend_base()
    redirect_response = RedirectResponse(url=f"{frontend_base}/" if frontend_base else "/", status_code=302)
    set_session_cookie(redirect_response, raw_token)
    return redirect_response
