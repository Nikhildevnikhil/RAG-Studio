from datetime import datetime, timedelta
from typing import Optional
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import settings
from backend.app.core.database import get_db, User, UserSession
from backend.app.core.rate_limiter import SlidingWindowRateLimiter
from backend.app.core.security import generate_session_token, hash_session_token


def extract_session_token(request: Request) -> Optional[str]:
    """Extracts the session token from the HttpOnly cookie or Authorization Bearer header."""
    cookie_token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token.strip()

    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        bearer = auth_header[7:].strip()
        if bearer:
            return bearer

    return None


def set_session_cookie(response: Response, raw_token: str) -> None:
    """Attaches the session token as an HttpOnly cookie."""
    max_age = int(settings.SESSION_EXPIRE_HOURS * 3600)
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=raw_token,
        max_age=max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    """Clears the session cookie from the client."""
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
    )


async def create_user_session(
    db: AsyncSession,
    user: User,
    request: Request,
) -> tuple[UserSession, str]:
    """Creates and persists a new opaque user session, returning (session, raw_token)."""
    raw_token = generate_session_token()
    token_hash = hash_session_token(raw_token)
    now = datetime.utcnow()
    expires_at = now + timedelta(hours=settings.SESSION_EXPIRE_HOURS)
    ip_address = SlidingWindowRateLimiter.get_client_ip(request)
    user_agent = (request.headers.get("user-agent") or "")[:300]

    session_obj = UserSession(
        user_id=user.id,
        token_hash=token_hash,
        ip_address=ip_address,
        user_agent=user_agent,
        created_at=now,
        expires_at=expires_at,
    )
    user.last_login_at = now
    db.add(session_obj)
    await db.commit()
    await db.refresh(session_obj)
    return session_obj, raw_token


def serialize_user(user: User) -> dict:
    """Returns a safe public representation of a User (never exposes password hashes or secrets)."""
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "avatar_url": user.avatar_url,
        "auth_provider": user.auth_provider,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
    }


async def get_optional_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """Resolves the authenticated user if a valid session exists; otherwise returns None."""
    raw_token = extract_session_token(request)
    if not raw_token:
        return None

    token_hash = hash_session_token(raw_token)
    stmt = (
        select(UserSession, User)
        .join(User, UserSession.user_id == User.id)
        .where(UserSession.token_hash == token_hash)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        return None

    user_session, user = row
    if user_session.revoked_at is not None:
        return None
    if user_session.expires_at < datetime.utcnow():
        return None
    if not user.is_active:
        return None

    return user


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """
    FastAPI dependency enforcing authentication on protected routes.
    When AUTH_REQUIRED=false, returns None if unauthenticated (or the user if logged in).
    """
    user = await get_optional_user(request, db)
    if user is None:
        if not settings.AUTH_REQUIRED:
            return None
        raise HTTPException(status_code=401, detail="Authentication required. Please sign in.")
    return user


async def require_admin(
    current_user: Optional[User] = Depends(get_current_user),
) -> Optional[User]:
    """FastAPI dependency restricting access to admin users."""
    if current_user is None:
        if not settings.AUTH_REQUIRED:
            return None
        raise HTTPException(status_code=401, detail="Authentication required.")
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator privileges required.")
    return current_user
