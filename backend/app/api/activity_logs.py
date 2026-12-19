import csv
import io
import json
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.auth import get_current_user
from backend.app.core.database import User, UserActivityLog, UserSession, get_db

router = APIRouter(prefix="/logs", tags=["activity-logs"])


def _escape_csv(val: Any) -> str:
    """Prevents CSV formula injection in spreadsheet clients."""
    s = "" if val is None else str(val)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{s}"
    return s


def _parse_iso_dt(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    try:
        cleaned = val.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        return dt.replace(tzinfo=None)
    except Exception:
        return None


def _build_filters(
    current_user: Optional[User],
    event_type: Optional[str],
    status_code: Optional[int],
    user_email: Optional[str],
    search: Optional[str],
    date_from: Optional[str],
    date_to: Optional[str],
) -> List[Any]:
    conditions: List[Any] = []
    is_admin = current_user is not None and current_user.role == "admin"

    if current_user is not None and not is_admin:
        conditions.append(UserActivityLog.user_id == current_user.id)
    elif user_email and user_email.strip() and is_admin:
        conditions.append(UserActivityLog.user_email.ilike(f"%{user_email.strip()}%"))

    if event_type and event_type.strip() and event_type.strip().lower() != "all":
        conditions.append(UserActivityLog.event_type == event_type.strip())

    if status_code is not None:
        conditions.append(UserActivityLog.status_code == status_code)

    dt_from = _parse_iso_dt(date_from)
    if dt_from:
        conditions.append(UserActivityLog.created_at >= dt_from)

    dt_to = _parse_iso_dt(date_to)
    if dt_to:
        conditions.append(UserActivityLog.created_at <= dt_to)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        conditions.append(
            or_(
                UserActivityLog.event_type.ilike(pattern),
                UserActivityLog.user_email.ilike(pattern),
                UserActivityLog.resource_type.ilike(pattern),
                UserActivityLog.resource_id.ilike(pattern),
                UserActivityLog.path.ilike(pattern),
                UserActivityLog.ip_address.ilike(pattern),
            )
        )

    return conditions


def _serialize_log(row: UserActivityLog) -> Dict[str, Any]:
    try:
        details = json.loads(row.details_json) if row.details_json else {}
    except Exception:
        details = {}

    return {
        "id": row.id,
        "user_id": row.user_id,
        "user_email": row.user_email,
        "event_type": row.event_type,
        "resource_type": row.resource_type,
        "resource_id": row.resource_id,
        "method": row.method,
        "path": row.path,
        "status_code": row.status_code,
        "ip_address": row.ip_address,
        "user_agent": row.user_agent,
        "details": details,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("")
async def list_activity_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    event_type: Optional[str] = Query(default=None),
    status_code: Optional[int] = Query(default=None),
    user_email: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    conditions = _build_filters(
        current_user=current_user,
        event_type=event_type,
        status_code=status_code,
        user_email=user_email,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )

    count_stmt = select(func.count(UserActivityLog.id))
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = (await db.execute(count_stmt)).scalar() or 0

    stmt = (
        select(UserActivityLog)
        .order_by(desc(UserActivityLog.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if conditions:
        stmt = stmt.where(*conditions)

    rows = (await db.execute(stmt)).scalars().all()

    return {
        "items": [_serialize_log(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "is_admin_view": current_user is not None and current_user.role == "admin",
    }


@router.get("/summary")
async def get_activity_log_summary(
    hours: int = Query(default=24, ge=1, le=720),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    now = datetime.utcnow()
    since = now - timedelta(hours=hours)
    is_admin = current_user is not None and current_user.role == "admin"

    base_conditions: List[Any] = [UserActivityLog.created_at >= since]
    if current_user is not None and not is_admin:
        base_conditions.append(UserActivityLog.user_id == current_user.id)

    total_events = (
        await db.execute(select(func.count(UserActivityLog.id)).where(*base_conditions))
    ).scalar() or 0

    login_success = (
        await db.execute(
            select(func.count(UserActivityLog.id)).where(
                *base_conditions,
                UserActivityLog.event_type.in_(["login_success", "google_login_success"]),
            )
        )
    ).scalar() or 0

    login_failed = (
        await db.execute(
            select(func.count(UserActivityLog.id)).where(
                *base_conditions,
                UserActivityLog.event_type.in_(["login_failed", "google_login_failed"]),
            )
        )
    ).scalar() or 0

    session_conditions: List[Any] = [
        UserSession.revoked_at.is_(None),
        UserSession.expires_at > now,
    ]
    if current_user is not None and not is_admin:
        session_conditions.append(UserSession.user_id == current_user.id)

    active_sessions = (
        await db.execute(select(func.count(UserSession.id)).where(*session_conditions))
    ).scalar() or 0

    event_breakdown_rows = (
        await db.execute(
            select(UserActivityLog.event_type, func.count(UserActivityLog.id))
            .where(*base_conditions)
            .group_by(UserActivityLog.event_type)
            .order_by(desc(func.count(UserActivityLog.id)))
            .limit(10)
        )
    ).all()

    return {
        "window_hours": hours,
        "total_events": total_events,
        "login_success": login_success,
        "login_failed": login_failed,
        "active_sessions": active_sessions,
        "is_admin_view": is_admin,
        "event_breakdown": [
            {"event_type": row[0], "count": row[1]} for row in event_breakdown_rows
        ],
    }


@router.get("/export")
async def export_activity_logs(
    event_type: Optional[str] = Query(default=None),
    status_code: Optional[int] = Query(default=None),
    user_email: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    conditions = _build_filters(
        current_user=current_user,
        event_type=event_type,
        status_code=status_code,
        user_email=user_email,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )

    stmt = (
        select(UserActivityLog)
        .order_by(desc(UserActivityLog.created_at))
        .limit(5000)
    )
    if conditions:
        stmt = stmt.where(*conditions)

    rows = (await db.execute(stmt)).scalars().all()

    output = io.StringIO()
    fieldnames = [
        "created_at",
        "user_email",
        "event_type",
        "resource_type",
        "resource_id",
        "method",
        "path",
        "status_code",
        "ip_address",
        "user_agent",
        "details_json",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    for r in rows:
        writer.writerow(
            {
                "created_at": _escape_csv(r.created_at.isoformat() if r.created_at else ""),
                "user_email": _escape_csv(r.user_email),
                "event_type": _escape_csv(r.event_type),
                "resource_type": _escape_csv(r.resource_type),
                "resource_id": _escape_csv(r.resource_id),
                "method": _escape_csv(r.method),
                "path": _escape_csv(r.path),
                "status_code": _escape_csv(r.status_code),
                "ip_address": _escape_csv(r.ip_address),
                "user_agent": _escape_csv(r.user_agent),
                "details_json": _escape_csv(r.details_json),
            }
        )

    filename = f"rag_studio_activity_logs_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.csv"
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
