"""Exercise the reset code lifecycle with a local user and mocked delivery."""

import httpx
import pytest
from fastapi import HTTPException, Request

from app.routers import auth
from app.tests.conftest import TestingSessionLocal


def test_reset_retires_all_codes_and_delivers_to_registered_address(monkeypatch, test_user):
    monkeypatch.delenv("TURNSTILE_SECRET", raising=False)
    monkeypatch.setenv("VERCEL_SEND_RESET_URL", "https://relay.invalid/reset")
    monkeypatch.setenv("EMAIL_RELAY_SECRET", "test" * 10)
    monkeypatch.setattr(auth, "allow_rate", lambda *args, **kwargs: True)
    request = Request({"type": "http", "client": ("testclient", 1234)})
    sent = []

    def relay(url, *, json, headers, timeout):
        sent.append((url, json, headers))
        return httpx.Response(200, request=httpx.Request("POST", url), json={"ok": True})

    monkeypatch.setattr(httpx, "post", relay)
    with TestingSessionLocal() as db:
        email = test_user.email.upper()
        monkeypatch.setenv("RESET_CODE_LENGTH", "6")
        digits = iter("012345678901")
        monkeypatch.setattr(auth.secrets, "choice", lambda _: next(digits))
        for _ in range(2):
            auth.forgot_password(auth.ForgotPassword(email=email), request, db)
        assert len(sent) == 2
        for url, body, headers in sent:
            assert url == "https://relay.invalid/reset"
            assert headers["x-api-key"] == "test" * 10
            assert body["to"] == test_user.email
        reset = auth.ResetPassword(email=email, code=sent[-1][1]["code"], new_password="replacement123")
        from app.deps import _user_from_token
        old_token = auth.create_access_token(test_user.id)
        reset.code = sent[0][1]["code"]
        with pytest.raises(HTTPException) as stale:
            auth.reset_password(reset, request, db)
        assert stale.value.status_code == 400
        reset.code = sent[1][1]["code"]
        response = auth.reset_password(reset, request, db)
        assert response.status_code == 204
        assert "Max-Age=0" in response.headers["set-cookie"]
        assert sent.pop()[1] == {"to": test_user.email, "action": "password_changed"}
        with pytest.raises(HTTPException) as revoked:
            _user_from_token(old_token, db)
        assert revoked.value.status_code == 401
        assert _user_from_token(auth.create_access_token(test_user.id, session_version=1), db).id == test_user.id
        assert auth.verify_password(reset.new_password, db.get(auth.User, test_user.id).password_hash)
        for _, body, _ in sent:
            reset.code = body["code"]
            with pytest.raises(HTTPException) as rejected:
                auth.reset_password(reset, request, db)
            assert rejected.value.status_code == 400


def test_direct_resend_message(monkeypatch):
    monkeypatch.delenv("VERCEL_SEND_RESET_URL", raising=False)
    monkeypatch.setenv("RESEND_API_KEY", "test-key")
    monkeypatch.setenv("EMAIL_FROM", "Test <reset@example.com>")
    monkeypatch.setenv("FRONTEND_URL", "https://app.example.com")

    def send(url, *, json, headers, timeout):
        assert url == "https://api.resend.com/emails"
        assert headers["Authorization"] == "Bearer test-key"
        assert json["to"] == ["friend+lists@example.com"]
        assert set(json) == {"to", "template"}
        assert json["template"] == {
            "id": "tobuylists-password-reset",
            "variables": {
                "CODE": "012345",
                "MINUTES": 15,
                "RESET_URL": "https://app.example.com/reset",
            },
        }
        return httpx.Response(200, request=httpx.Request("POST", url), json={"id": "test"})

    monkeypatch.setattr(httpx, "post", send)
    result = auth._send_reset_code_email("friend+lists@example.com", "012345", 15)
    assert result["provider"] == "resend"


def test_reset_config_reflects_server_verification(monkeypatch, client):
    monkeypatch.delenv("TURNSTILE_SECRET", raising=False)
    assert client.get("/auth/password-reset-config").json() == {
        "captcha_required": False, "site_key": None,
    }

    monkeypatch.setenv("TURNSTILE_SECRET", "test-verification-secret")
    monkeypatch.setenv("TURNSTILE_SITE_KEY", "test-public-site-key")
    assert client.get("/auth/password-reset-config").json() == {
        "captcha_required": True, "site_key": "test-public-site-key",
    }


def test_forgot_requires_and_verifies_turnstile(monkeypatch, client, test_user):
    monkeypatch.setenv("TURNSTILE_SECRET", "test-verification-secret")
    monkeypatch.setenv("DISABLE_RATE_LIMITS", "1")
    sent = []
    monkeypatch.setattr(auth, "_send_reset_code_email", lambda **kwargs: sent.append(kwargs))
    assert client.post("/auth/forgot-password", json={"email": test_user.email}).status_code == 400

    def verify(url, *, data, timeout):
        assert url == "https://challenges.cloudflare.com/turnstile/v0/siteverify"
        assert data == {"secret": "test-verification-secret", "response": "challenge-token"}
        return httpx.Response(200, json={"success": True})

    monkeypatch.setattr(httpx, "post", verify)
    response = client.post("/auth/forgot-password", json={
        "email": test_user.email, "captcha_token": "challenge-token",
    })
    assert response.status_code == 200
    assert len(sent) == 1


def test_forgot_to_reset_to_login_with_case_insensitive_email(monkeypatch, client, test_user):
    monkeypatch.delenv("TURNSTILE_SECRET", raising=False)
    monkeypatch.setenv("DISABLE_RATE_LIMITS", "1")
    sent = []
    monkeypatch.setattr(auth, "_send_reset_code_email", lambda **kwargs: sent.append(kwargs))

    requested = client.post("/auth/forgot-password", json={"email": test_user.email.upper()})
    assert requested.status_code == 200
    assert requested.json() == {"ok": True}
    assert len(sent) == 1
    assert sent[0]["to"] == test_user.email

    reset = client.post("/auth/reset-password", json={
        "email": test_user.email.upper(),
        "code": sent[0]["code"],
        "new_password": "new-password-123",
    })
    assert reset.status_code == 204

    login = client.post("/auth/token", data={
        "username": test_user.email,
        "password": "new-password-123",
    })
    assert login.status_code == 200
    assert "access_token" in login.cookies


def test_limits_survive_sessions(monkeypatch):
    from app import reset_limits
    monkeypatch.setattr(reset_limits.time, "time", lambda: 100)
    def allowed():
        with TestingSessionLocal() as db:
            return reset_limits.allow("example", "reset-email", db=db, max_requests=1, window_seconds=60)

    assert allowed()
    assert not allowed()
    monkeypatch.setattr(reset_limits.time, "time", lambda: 160)
    assert allowed()


def test_change_revokes_existing_login(test_user, monkeypatch):
    from app.deps import _user_from_token
    sent = []
    monkeypatch.setattr(auth, "_send_reset_code_email", lambda **kwargs: sent.append(kwargs))
    with TestingSessionLocal() as db:
        user = db.get(auth.User, test_user.id)
        user.password_hash = auth.hash_password("first-password")
        db.commit()
        token = auth.create_access_token(user.id)
        auth.change_password(auth.ChangePassword(current_password="first-password",
                                                 new_password="second-password"), db, user)
        assert sent == [{"to": test_user.email}]
        with pytest.raises(HTTPException) as revoked:
            _user_from_token(token, db)
        assert revoked.value.status_code == 401


def test_reset_email_is_bound_and_attempts_are_limited(monkeypatch, test_user):
    monkeypatch.delenv("TURNSTILE_SECRET", raising=False)
    monkeypatch.setenv("MAX_RESET_CODE_ATTEMPTS", "1")
    request = Request({"type": "http", "client": ("testclient", 1234)})
    sent = []
    monkeypatch.setattr(auth, "_send_reset_code_email", lambda **kwargs: sent.append(kwargs))
    with TestingSessionLocal() as db:
        other = "other@example.com"
        for email in (test_user.email, other):
            assert auth.forgot_password(auth.ForgotPassword(email=email), request, db) == {"ok": True}
        assert len(sent) == 1
        code = sent[0]["code"]
        wrong = ("1" if code[0] == "0" else "0") + code[1:]
        for email, value in [(other, code), (test_user.email, wrong), (test_user.email, code)]:
            payload = auth.ResetPassword(email=email, code=value, new_password="replacement123")
            with pytest.raises(HTTPException) as rejected:
                auth.reset_password(payload, request, db)
            assert rejected.value.detail == "Invalid or expired code"
        assert db.get(auth.User, test_user.id).password_hash == test_user.password_hash
