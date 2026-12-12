import smtplib
from email.message import EmailMessage
from typing import Optional
import httpx
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models.automation import AlertNotification


def _send_smtp_email(subject: str, body_text: str) -> str:
    """Send real SMTP email alert if SMTP settings and recipient emails are configured."""
    if not (settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD and settings.ALERT_RECIPIENT_EMAILS):
        return "EXTERNAL_NOT_CONFIGURED"
    recipients = [e.strip() for e in settings.ALERT_RECIPIENT_EMAILS.split(",") if e.strip()]
    if not recipients:
        return "EXTERNAL_NOT_CONFIGURED"

    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.EMAIL_FROM_ADDRESS
        msg["To"] = ", ".join(recipients)
        msg.set_content(body_text)

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=8) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return "SENT_EXTERNAL"
    except Exception as exc:
        return f"EXTERNAL_ERROR: {str(exc)[:80]}"


def _send_webhook_alert(payload: dict) -> str:
    """Send real JSON webhook alert (Slack/Teams/Custom) if ALERT_WEBHOOK_URL is configured."""
    if not settings.ALERT_WEBHOOK_URL:
        return "EXTERNAL_NOT_CONFIGURED"
    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.post(settings.ALERT_WEBHOOK_URL, json=payload)
            if 200 <= resp.status_code < 300:
                return "SENT_EXTERNAL"
            return f"EXTERNAL_HTTP_{resp.status_code}"
    except Exception as exc:
        return f"EXTERNAL_ERROR: {str(exc)[:80]}"


def create_and_dispatch_alert(
    db: Session,
    alert_type: str,
    severity: str,
    title: str,
    message: str,
    job_id: Optional[int] = None,
    tracking_id: Optional[str] = None,
    deduplicate_open: bool = True,
) -> AlertNotification:
    """Persist an operational alert in DB and dispatch to SMTP/Webhook if configured."""
    if deduplicate_open and job_id is not None:
        existing = (
            db.query(AlertNotification)
            .filter(
                AlertNotification.job_id == job_id,
                AlertNotification.alert_type == alert_type,
                AlertNotification.is_acknowledged == False,
            )
            .first()
        )
        if existing:
            existing.severity = severity
            existing.title = title
            existing.message = message
            db.flush()
            return existing

    channels_used = ["IN_APP"]
    delivery_status = "TRIGGERED_IN_APP"

    smtp_res = _send_smtp_email(f"[FFC ALERT - {severity}] {title}", f"{title}\nTracking: {tracking_id or 'N/A'}\n\n{message}")
    if smtp_res == "SENT_EXTERNAL":
        channels_used.append("SMTP_EMAIL")
        delivery_status = "SENT_EXTERNAL"

    webhook_res = _send_webhook_alert({
        "alert_type": alert_type,
        "severity": severity,
        "tracking_id": tracking_id,
        "title": title,
        "message": message,
        "text": f"[{severity}] {title} ({tracking_id or 'Shop'}): {message}",
    })
    if webhook_res == "SENT_EXTERNAL":
        channels_used.append("WEBHOOK")
        delivery_status = "SENT_EXTERNAL"

    alert = AlertNotification(
        job_id=job_id,
        tracking_id=tracking_id,
        alert_type=alert_type,
        severity=severity,
        title=title,
        message=message,
        delivery_channel="+".join(channels_used),
        delivery_status=delivery_status,
        is_acknowledged=False,
    )
    db.add(alert)
    db.flush()
    return alert
