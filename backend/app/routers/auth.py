import logging
import os
import secrets
from datetime import datetime, timedelta, timezone

import httpx
from pydantic import BaseModel, EmailStr, Field
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, Response, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.users import user_by_email
from app.database import get_db
from app.models import User, PasswordResetCode
from app.schemas import RegisterRequest, UserRead, TokenResponse
from app.security import (
    hash_password,
    verify_password,
    create_access_token,
)
from app.security_cookies import set_login_cookie, clear_login_cookie
from app.config import env_flag, get_frontend_url
from app.email_security import relay_secret
from app.reset_limits import allow as allow_rate
from app.deps import get_current_user_any as get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if user_by_email(db, payload.email):
        raise HTTPException(status_code=400, detail="Email already registered")
    u = User(email=payload.email, password_hash=hash_password(payload.password))
    db.add(u)
    db.commit()
    db.refresh(u)
    # Contact sync must not block account creation.
    try:
        from app.email_resend import ensure_contact as _ensure
        _ensure(u.email, getattr(u, "name", None))
    except Exception:
        pass
    return UserRead(id=u.id, email=u.email)

@router.post("/token", response_model=TokenResponse, response_model_exclude_none=True)
def token(
    response: Response,
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    u = user_by_email(db, form.username)
    if not u or not u.password_hash or not verify_password(form.password, u.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="Incorrect email or password")
    jwt = create_access_token(u.id, session_version=u.session_version)
    set_login_cookie(response, jwt)
    if env_flag("AUTH_HEADER_FALLBACK_ENABLED"):
        return TokenResponse(access_token=jwt)
    return TokenResponse()

@router.post("/logout", status_code=204)
def logout():
    resp = Response(status_code=204)
    clear_login_cookie(resp)
    return resp

class ChangePassword(BaseModel):
    current_password: str | None = None
    new_password: str = Field(..., min_length=8, max_length=128)

@router.post("/change-password", status_code=204)
def change_password(payload: ChangePassword,
                    db: Session = Depends(get_db),
                    current: User = Depends(get_current_user),
                    background_tasks: BackgroundTasks = None):
    version = current.session_version
    current = db.get(User, current.id, with_for_update=True, populate_existing=True)
    if current is None or current.session_version != version:
        raise HTTPException(status_code=401, detail="Sign in again")
    # If user already has a password, require current_password
    if current.password_hash:
        if not payload.current_password or not verify_password(payload.current_password, current.password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Current password is incorrect")
    _replace_password(db, current, payload.new_password)
    recipient = current.email
    db.commit()
    _queue_email(background_tasks, to=recipient)
    response = Response(status_code=204)
    clear_login_cookie(response)
    return response


def _replace_password(db: Session, user: User, password: str) -> None:
    user.session_version += 1
    user.password_hash = hash_password(password)
    db.query(PasswordResetCode).filter_by(user_id=user.id, used_at=None).update(
        {PasswordResetCode.used_at: datetime.now(timezone.utc)}
    )


class ForgotPassword(BaseModel):
    email: EmailStr
    captcha_token: str | None = None


class ResetPassword(BaseModel):
    code: str = Field(..., pattern=r"^[0-9]{6,12}$")
    email: EmailStr
    new_password: str = Field(..., min_length=8, max_length=128)


@router.get("/password-reset-config")
def password_reset_config():
    """Public widget configuration; the verification secret never leaves the API."""
    required = bool((os.getenv("TURNSTILE_SECRET") or "").strip())
    return {
        "captcha_required": required,
        "site_key": (os.getenv("TURNSTILE_SITE_KEY") or "").strip() if required else None,
    }


@router.post("/forgot-password")
def forgot_password(payload: ForgotPassword, request: Request, db: Session = Depends(get_db),
                    background_tasks: BackgroundTasks = None):
    ip = request.client.host if request.client else "?"
    if not allow_rate(ip, "forgot-ip", db=db, max_requests=int(os.getenv("FORGOT_LIMIT_PER_IP", "5")), window_seconds=3600):
        raise HTTPException(status_code=429, detail="Too many requests, try again later")

    # Optional CAPTCHA (Cloudflare Turnstile)
    secret = (os.getenv("TURNSTILE_SECRET") or "").strip()
    if secret:
        token = (payload.captcha_token or "").strip()
        if not token:
            raise HTTPException(status_code=400, detail="Captcha required")
        try:
            r = httpx.post(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                data={"secret": secret, "response": token},
                timeout=10.0,
            )
            data = r.json()
            if not data.get("success"):
                raise HTTPException(status_code=400, detail="Captcha invalid")
        except HTTPException:
            raise
        except Exception:
            # Fail closed if verification endpoint is unreachable
            raise HTTPException(status_code=400, detail="Captcha check failed")

    email = str(payload.email)
    if not allow_rate(email.lower(), "forgot-email", db=db,
                      max_requests=int(os.getenv("FORGOT_LIMIT_PER_EMAIL", "3")), window_seconds=3600):
        return {"ok": True}

    length = max(6, min(12, int(os.getenv("RESET_CODE_LENGTH", "6"))))
    code = "".join(secrets.choice("0123456789") for _ in range(length))
    minutes = max(1, min(60, int(os.getenv("RESET_CODE_EXPIRE_MINUTES", "15"))))
    digest = hash_password(code)
    user = user_by_email(db, email, lock=True)
    if user:
        now = datetime.now(timezone.utc)
        recipient = user.email
        db.query(PasswordResetCode).filter_by(user_id=user.id, used_at=None).update(
            {PasswordResetCode.used_at: now}
        )
        db.add(PasswordResetCode(user_id=user.id, code_hash=digest,
                                 expires_at=now + timedelta(minutes=minutes)))
        db.commit()
        _queue_email(background_tasks, to=recipient, code=code, minutes=minutes)
    return {"ok": True}


_DUMMY_HASH = hash_password(secrets.token_hex(16))


@router.post("/reset-password", status_code=204)
def reset_password(payload: ResetPassword, request: Request, db: Session = Depends(get_db),
                   background_tasks: BackgroundTasks = None):
    ip = request.client.host if request.client else "?"
    email = str(payload.email)
    for identity, scope, limit in (
        (ip, "reset-ip", os.getenv("RESET_LIMIT_PER_IP", "20")),
        (email.lower(), "reset-email", os.getenv("RESET_LIMIT_PER_EMAIL", "10")),
    ):
        if not allow_rate(identity, scope, db=db, max_requests=int(limit), window_seconds=3600):
            raise HTTPException(status_code=429, detail="Too many requests, try again later")

    user = user_by_email(db, email, lock=True)
    now = datetime.now(timezone.utc)
    latest = None
    if user:
        latest = (db.query(PasswordResetCode)
                  .filter_by(user_id=user.id, used_at=None)
                  .filter(PasswordResetCode.expires_at > now)
                  .order_by(PasswordResetCode.id.desc()).with_for_update().first())
    valid = verify_password(payload.code, latest.code_hash if latest else _DUMMY_HASH)
    limit = int(os.getenv("MAX_RESET_CODE_ATTEMPTS", "5"))
    if not latest or not valid or latest.attempts >= limit:
        if latest:
            latest.attempts += 1
            if latest.attempts >= limit:
                latest.used_at = now
            db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired code")

    recipient = user.email
    _replace_password(db, user, payload.new_password)
    db.commit()
    _queue_email(background_tasks, to=recipient)
    response = Response(status_code=204)
    clear_login_cookie(response)
    return response


def _queue_email(tasks: BackgroundTasks | None, **kwargs):
    def deliver():
        try:
            _send_reset_code_email(**kwargs)
        except Exception as exc:
            logging.getLogger("app.email").error("Account email failed (%s)", type(exc).__name__)

    if tasks is None:
        deliver()
    else:
        tasks.add_task(deliver)


def _send_reset_code_email(to: str, code: str | None = None, minutes: int = 15) -> dict:
    """Without a code, send only the password change notification."""
    from email.message import EmailMessage

    changed = code is None
    sender = "ToBuyLists <no-reply@tobuylists.com>"
    subject = "Your ToBuyLists password was changed"
    notice = ("Your password was changed and previous sessions were revoked. "
              "If this was not you, secure your email and reset your password at https://www.tobuylists.com/reset.")

    vercel_url = os.getenv("VERCEL_SEND_RESET_URL")
    if vercel_url:
        headers = {"x-api-key": relay_secret()}
        payload = {"to": to, "action": "password_changed"} if changed else {"to": to, "code": code, "minutes": minutes}
        r = httpx.post(vercel_url, json=payload, headers=headers, timeout=15.0)
        try:
            r.raise_for_status()
        except httpx.HTTPStatusError as e:
            logging.getLogger("app.email").error("Vercel send failed status=%s", e.response.status_code)
            raise
        if r.json().get("ok") is not True:
            raise RuntimeError("Reset relay did not confirm delivery")
        return {"provider": "vercel", "status": r.status_code}

    rk = os.getenv("RESEND_API_KEY")
    if rk:
        reset_link = f"{get_frontend_url()}/reset"
        payload = {"from": sender, "to": [to], "subject": subject, "text": notice} if changed else {
            "to": [to],
            "template": {
                "id": "tobuylists-password-reset",
                "variables": {"CODE": code, "MINUTES": minutes, "RESET_URL": reset_link},
            },
        }
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {rk}", "Content-Type": "application/json"},
            json=payload,
            timeout=10.0,
        )
        try:
            r.raise_for_status()
        except httpx.HTTPStatusError as e:
            logging.getLogger("app.email").error("Resend error status=%s", e.response.status_code)
            raise
        return {"provider": "resend", "status": r.status_code}

    # Fallback to SMTP if configured
    host = os.getenv("SMTP_HOST")
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER")
    pwd = os.getenv("SMTP_PASS")
    if host and user and pwd:
        import smtplib

        msg = EmailMessage()
        msg["Subject"] = subject if changed else "ToBuyLists: Your reset code"
        msg["From"] = os.getenv("EMAIL_FROM") or sender
        msg["To"] = to
        if changed:
            msg.set_content(notice)
        else:
            msg.set_content(
                f"Hello,\n\n"
                f"We received a request to reset your ToBuyLists password.\n"
                f"Reset code: {code}\n"
                f"This code expires in {minutes} minutes.\n"
                f"If you did not request this, you can ignore this email.\n"
            )
            msg.add_alternative(
                f"""
                <p>Hello,</p>
                <p>We received a request to reset your ToBuyLists password.</p>
                <p>Use this reset code in the app:</p>
                <pre style=\"background:#f6f8fa;padding:12px;border-radius:6px;white-space:pre-wrap;word-break:break-all;\">{code}</pre>
                <p>This code expires in {minutes} minutes.</p>
                <p>If you did not request this, you can ignore this email.</p>
                """,
                subtype="html",
            )

        with smtplib.SMTP(host, port, timeout=10) as s:
            s.starttls()
            s.login(user, pwd)
            s.send_message(msg)
        return {"provider": "smtp"}
    raise RuntimeError("No password reset email provider configured")
