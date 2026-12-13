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
        for _ in range(2):
            auth.forgot_password(auth.ForgotPassword(email=email), request, db)
        assert len(sent) == 2
        for url, body, headers in sent:
            assert url == "https://relay.invalid/reset"
            assert headers["x-api-key"] == "test" * 10
            assert body["to"] == test_user.email
        reset = auth.ResetPassword(email=email, code=sent[-1][1]["code"], new_password="replacement123")
        assert auth.reset_password(reset, request, db).status_code == 204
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
                "RESET_URL": "https://app.example.com/reset?code=012345&email=friend%2Blists%40example.com",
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
