import json
import os
import tempfile
from unittest.mock import AsyncMock, patch

import httpx
import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

from backend.app.api.auth import auth_rate_limiter
from backend.app.core.audit_logger import sanitize_details
from backend.app.core.config import settings
from backend.app.core.database import Base, User, UserActivityLog, get_db
from backend.app.main import app


@pytest_asyncio.fixture
async def test_client_and_session():
    auth_rate_limiter.history.clear()
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    test_engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}", echo=False)
    TestSessionLocal = sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)

    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async def override_get_db():
        async with TestSessionLocal() as session:
            yield session

    orig_auth_required = settings.AUTH_REQUIRED
    orig_client_id = settings.GOOGLE_OAUTH_CLIENT_ID
    orig_client_secret = settings.GOOGLE_OAUTH_CLIENT_SECRET
    orig_admin_email = settings.ADMIN_EMAIL
    orig_rate_limit = settings.AUTH_RATE_LIMIT_PER_MINUTE

    settings.AUTH_REQUIRED = True
    settings.ADMIN_EMAIL = None
    settings.AUTH_RATE_LIMIT_PER_MINUTE = 100
    app.dependency_overrides[get_db] = override_get_db

    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            yield client, TestSessionLocal
    finally:
        app.dependency_overrides.clear()
        settings.AUTH_REQUIRED = orig_auth_required
        settings.GOOGLE_OAUTH_CLIENT_ID = orig_client_id
        settings.GOOGLE_OAUTH_CLIENT_SECRET = orig_client_secret
        settings.ADMIN_EMAIL = orig_admin_email
        settings.AUTH_RATE_LIMIT_PER_MINUTE = orig_rate_limit
        await test_engine.dispose()
        if os.path.exists(db_path):
            try:
                os.remove(db_path)
            except OSError:
                pass


def test_sanitize_details_redacts_secrets():
    cleaned = sanitize_details(
        {
            "email": "a@b.com",
            "password": "my-secret-password",
            "api_key": "sk-123456",
            "nested": {"session_token": "abc", "ok": True},
        }
    )
    assert cleaned["email"] == "a@b.com"
    assert cleaned["password"] == "[REDACTED]"
    assert cleaned["api_key"] == "[REDACTED]"
    assert cleaned["nested"]["session_token"] == "[REDACTED]"
    assert cleaned["nested"]["ok"] is True


@pytest.mark.asyncio
async def test_protected_routes_require_auth(test_client_and_session):
    client, _ = test_client_and_session
    for path in ["/api/v1/documents", "/api/v1/pipelines", "/api/v1/logs", "/api/v1/analytics/dashboard"]:
        res = await client.get(path)
        assert res.status_code == 401, f"Expected 401 on {path}, got {res.status_code}"

    health = await client.get("/health")
    assert health.status_code == 200


@pytest.mark.asyncio
async def test_register_login_logout_and_audit_logs(test_client_and_session):
    client, SessionLocal = test_client_and_session

    # 1. First user registers -> becomes admin, password stored as Argon2id hash
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Admin User", "email": "admin@example.com", "password": "StrongPassword!1"},
    )
    assert reg_res.status_code == 200
    assert reg_res.json()["user"]["role"] == "admin"
    assert "password_hash" not in reg_res.json()["user"]
    set_cookie = reg_res.headers.get("set-cookie", "").lower()
    assert "httponly" in set_cookie

    async with SessionLocal() as db:
        db_user = (await db.execute(select(User).where(User.email == "admin@example.com"))).scalars().first()
        assert db_user is not None
        assert db_user.password_hash.startswith("$argon2id$")

    # 2. Duplicate registration rejected with 409
    dup_res = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Dup", "email": "admin@example.com", "password": "StrongPassword!2"},
    )
    assert dup_res.status_code == 409

    # 3. Authenticated access to protected endpoint works
    me_res = await client.get("/api/v1/auth/me")
    assert me_res.status_code == 200
    assert me_res.json()["authenticated"] is True

    pipe_res = await client.post("/api/v1/pipelines", json={"name": "Test Pipe"})
    assert pipe_res.status_code == 200

    # 4. Logout revokes session
    logout_res = await client.post("/api/v1/auth/logout")
    assert logout_res.status_code == 200
    assert (await client.get("/api/v1/pipelines")).status_code == 401

    # 5. Wrong password rejected and logged
    bad_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # 6. Register second user -> gets 'user' role, sees ONLY own logs
    reg2 = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Member User", "email": "member@example.com", "password": "MemberPassword!1"},
    )
    assert reg2.status_code == 200
    assert reg2.json()["user"]["role"] == "user"

    member_logs = await client.get("/api/v1/logs")
    assert member_logs.status_code == 200
    assert member_logs.json()["is_admin_view"] is False
    assert all(item["user_email"] == "member@example.com" for item in member_logs.json()["items"])

    # Member cannot update server settings (admin only)
    settings_res = await client.post("/api/v1/settings", json={"ollama_url": "http://localhost:11434"})
    assert settings_res.status_code == 403

    # 7. Sign back in as admin -> sees all logs including failed login & pipeline creation
    await client.post("/api/v1/auth/logout")
    good_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "StrongPassword!1"},
    )
    assert good_login.status_code == 200

    admin_logs = await client.get("/api/v1/logs?page_size=50")
    assert admin_logs.status_code == 200
    assert admin_logs.json()["is_admin_view"] is True
    event_types = {item["event_type"] for item in admin_logs.json()["items"]}
    assert {"register", "login_failed", "login_success", "logout", "pipeline_create"}.issubset(event_types)

    # Confirm no password ever appears in any log entry
    async with SessionLocal() as db:
        rows = (await db.execute(select(UserActivityLog))).scalars().all()
        blob = json.dumps([r.details_json for r in rows])
        assert "StrongPassword!1" not in blob
        assert "WrongPassword" not in blob

    # CSV export works
    csv_res = await client.get("/api/v1/logs/export")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "pipeline_create" in csv_res.text


@pytest.mark.asyncio
async def test_google_oauth_flow_with_pkce_and_state_validation(test_client_and_session):
    client, _ = test_client_and_session
    settings.GOOGLE_OAUTH_CLIENT_ID = "test-client-id"
    settings.GOOGLE_OAUTH_CLIENT_SECRET = "test-client-secret"

    # 1. Start redirects to Google with state & PKCE S256
    start_res = await client.get("/api/v1/auth/google/start", follow_redirects=False)
    assert start_res.status_code == 302
    loc = start_res.headers["location"]
    assert "accounts.google.com" in loc
    assert "code_challenge_method=S256" in loc

    from urllib.parse import parse_qs, urlparse
    state = parse_qs(urlparse(loc).query)["state"][0]

    # 2. Invalid state redirects with auth_error
    bad_cb = await client.get("/api/v1/auth/google/callback?code=abc&state=invalid-state", follow_redirects=False)
    assert bad_cb.status_code == 302
    assert "auth_error=" in bad_cb.headers["location"]

    # 3. Valid callback exchanges code, creates user, sets HttpOnly cookie
    fake_token_resp = httpx.Response(200, json={"access_token": "fake-google-token"})
    fake_userinfo_resp = httpx.Response(
        200,
        json={
            "sub": "google-sub-123",
            "email": "guser@example.com",
            "email_verified": True,
            "name": "Google Tester",
            "picture": "https://example.com/pic.png",
        },
    )

    mock_http_client = AsyncMock()
    mock_http_client.__aenter__.return_value = mock_http_client
    mock_http_client.__aexit__.return_value = None
    mock_http_client.post.return_value = fake_token_resp
    mock_http_client.get.return_value = fake_userinfo_resp

    with patch("backend.app.api.auth.httpx.AsyncClient", return_value=mock_http_client):
        cb_res = await client.get(
            f"/api/v1/auth/google/callback?code=valid-code&state={state}",
            follow_redirects=False,
        )

    assert cb_res.status_code == 302
    assert "auth_error=" not in cb_res.headers["location"]
    assert "httponly" in cb_res.headers.get("set-cookie", "").lower()

    me_res = await client.get("/api/v1/auth/me")
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "guser@example.com"
    assert me_res.json()["user"]["auth_provider"] == "google"

    # 4. Replaying the same state fails
    replay_res = await client.get(
        f"/api/v1/auth/google/callback?code=valid-code&state={state}",
        follow_redirects=False,
    )
    assert replay_res.status_code == 302
    assert "auth_error=" in replay_res.headers["location"]
