import json
import logging
from typing import Any, Dict, Optional
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.database import User, UserActivityLog
from backend.app.core.rate_limiter import SlidingWindowRateLimiter

logger = logging.getLogger(__name__)

_SENSITIVE_KEY_FRAGMENTS = (
    "password",
    "passwd",
    "secret",
    "token",
    "api_key",
    "apikey",
    "authorization",
    "cookie",
    "code_verifier",
    "credential",
)


def sanitize_details(details: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Removes or redacts any sensitive keys before persisting audit log details."""
    if not details or not isinstance(details, dict):
        return {}

    cleaned: Dict[str, Any] = {}
    for key, value in details.items():
        k_lower = str(key).lower()
        if any(frag in k_lower for frag in _SENSITIVE_KEY_FRAGMENTS):
            cleaned[key] = "[REDACTED]"
        elif isinstance(value, dict):
            cleaned[key] = sanitize_details(value)
        elif isinstance(value, (list, tuple)):
            cleaned[key] = [
                sanitize_details(item) if isinstance(item, dict) else str(item)[:200]
                if isinstance(item, str) else item
                for item in value[:50]
            ]
        elif isinstance(value, str) and len(value) > 500:
            cleaned[key] = value[:500] + "..."
        else:
            cleaned[key] = value
    return cleaned


async def log_user_event(
    db: AsyncSession,
    request: Optional[Request],
    event_type: str,
    user: Optional[User] = None,
    user_email: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    status_code: Optional[int] = 200,
    details: Optional[Dict[str, Any]] = None,
    commit: bool = True,
) -> Optional[UserActivityLog]:
    """Persists a sanitized user activity audit event in SQLite."""
    try:
        ip_address = SlidingWindowRateLimiter.get_client_ip(request) if request else None
        user_agent = (request.headers.get("user-agent") or "")[:300] if request else None
        method = request.method if request else None
        path = request.url.path[:255] if request else None

        entry = UserActivityLog(
            user_id=user.id if user else None,
            user_email=user.email if user else (user_email[:255] if user_email else None),
            event_type=event_type[:64],
            resource_type=resource_type[:64] if resource_type else None,
            resource_id=str(resource_id)[:128] if resource_id is not None else None,
            method=method,
            path=path,
            status_code=status_code,
            ip_address=ip_address,
            user_agent=user_agent,
            details_json=json.dumps(sanitize_details(details)),
        )
        db.add(entry)
        if commit:
            await db.commit()
            await db.refresh(entry)
        return entry
    except Exception as exc:
        logger.warning("Failed to record audit log event '%s': %s", event_type, exc)
        return None
