import json
from fastapi_mail import ConnectionConfig, FastMail, MessageSchema, MessageType
from pydantic import SecretStr
from pywebpush import WebPushException, webpush
from sqlalchemy.orm import Session

from config import settings
from models import PushSubscription

mail_conf = ConnectionConfig(
    MAIL_USERNAME=settings.mail_username,
    MAIL_PASSWORD=SecretStr(str(settings.mail_password)) if hasattr(settings, "mail_password") else SecretStr(""),
    MAIL_FROM=settings.mail_from,
    MAIL_PORT=settings.mail_port,
    MAIL_SERVER=settings.mail_server,
    MAIL_FROM_NAME=settings.mail_from_name,
    MAIL_STARTTLS=settings.mail_starttls,
    MAIL_SSL_TLS=settings.mail_ssl_tls,
    USE_CREDENTIALS=bool(settings.mail_username),
    VALIDATE_CERTS=True,
)


async def send_reset_email(email: str, token: str):
    """Send password reset email via fastapi-mail, or mock to stdout if unconfigured."""
    if not settings.mail_username or not settings.mail_password:
        print(f"\n\n{'=' * 40}")
        print("MOCK EMAIL SENT (SMTP Not Configured)")
        print(f"To: {email}")
        print("Subject: Password Reset Token")
        print(f"Token: {token}")
        print(f"{'=' * 40}\n\n")
        return

    from fastapi_mail import NameEmail

    message = MessageSchema(
        subject="Outpass System: Password Reset",
        recipients=[NameEmail(email=email, name=email)],
        body=(
            "You requested a password reset. Your reset token is:\n\n"
            f"{token}\n\n"
            "Paste this token directly into the app to reset your password. It expires in 15 minutes."
        ),
        subtype=MessageType.plain,
    )
    fm = FastMail(mail_conf)
    try:
        await fm.send_message(message)
    except Exception as e:
        print(f"Failed to send email: {e}")


def send_web_push(db: Session, user_id: int, payload: dict):
    """Send web push notifications to a user's registered devices."""
    if not settings.vapid_private_key or not settings.vapid_public_key:
        print("Web Push disabled. VAPID keys not configured in backend.")
        return

    subscriptions = db.query(PushSubscription).filter(PushSubscription.user_id == user_id).all()
    for sub in subscriptions:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=json.dumps(payload),
                vapid_private_key=settings.vapid_private_key,
                vapid_claims={"sub": settings.vapid_claims_email or "mailto:system@outpass.com"},
            )
        except WebPushException as ex:
            if ex.response and ex.response.status_code in [404, 410]:
                db.delete(sub)
                db.commit()
            else:
                print(f"Web Push Error: {repr(ex)}")
