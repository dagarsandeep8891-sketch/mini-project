"""Web Push (VAPID) + Outbox delivery, exponential backoff retries, and atomic HOD escalation."""
import datetime as dt
import json
import os
from urllib.parse import urlparse
from sqlalchemy import or_, update
from sqlalchemy.orm import Session
from . import models, predictor

try:
    from pywebpush import webpush, WebPushException
except ImportError:  # pragma: no cover - fallback if optional dep missing
    webpush = None

    class WebPushException(Exception):
        response = None


HIGH_RISK_THRESHOLD = predictor.HIGH_MIN  # 0.65 — matches ML model's HIGH classification threshold
DEFAULT_ESCALATION_MINUTES = 30
DEFAULT_MAX_ATTEMPTS = 5
DEFAULT_RETRY_BASE_SECONDS = 60
MAX_CONSECUTIVE_FAILURES = 5
PROCESSING_STALE_MINUTES = 5


def get_vapid_config() -> tuple[str | None, str | None, str]:
    pub = (os.getenv("VAPID_PUBLIC_KEY") or "").strip() or None
    priv = (os.getenv("VAPID_PRIVATE_KEY") or "").strip() or None
    sub = (os.getenv("VAPID_CLAIMS_SUB") or "mailto:alerts@campora.local").strip()
    return pub, priv, sub


def get_escalation_minutes() -> int:
    raw = (os.getenv("ALERT_ESCALATION_MINUTES") or str(DEFAULT_ESCALATION_MINUTES)).strip()
    try:
        return max(0, int(raw))
    except ValueError:
        return DEFAULT_ESCALATION_MINUTES


def get_max_attempts() -> int:
    raw = (os.getenv("NOTIFICATION_MAX_ATTEMPTS") or str(DEFAULT_MAX_ATTEMPTS)).strip()
    try:
        return max(1, int(raw))
    except ValueError:
        return DEFAULT_MAX_ATTEMPTS


def get_retry_base_seconds() -> int:
    raw = (os.getenv("NOTIFICATION_RETRY_BASE_SECONDS") or str(DEFAULT_RETRY_BASE_SECONDS)).strip()
    try:
        return max(1, int(raw))
    except ValueError:
        return DEFAULT_RETRY_BASE_SECONDS


def is_configured() -> bool:
    pub, priv, _ = get_vapid_config()
    return bool(pub and priv and webpush is not None)


def get_public_key() -> str | None:
    pub, _, _ = get_vapid_config()
    return pub


def validate_endpoint(endpoint: str) -> str:
    ep = (endpoint or "").strip()
    parsed = urlparse(ep)
    if parsed.scheme == "https" and parsed.netloc:
        return ep
    if parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1"):
        return ep
    raise ValueError("Push subscription endpoint must use HTTPS (or localhost for local development)")


def _as_utc(d: dt.datetime | None) -> dt.datetime | None:
    if d is None:
        return None
    return d.replace(tzinfo=dt.timezone.utc) if d.tzinfo is None else d.astimezone(dt.timezone.utc)


def _sanitize_error(err: str | None) -> str | None:
    if not err:
        return None
    clean = " ".join(str(err).split())
    return clean[:200]


def resolve_teacher_recipients(db: Session, student: models.Student) -> list[int]:
    """Return deduplicated active teacher user_ids responsible for the student."""
    teacher_ids: list[int] = []

    assigned_rows = (
        db.query(models.User.id)
        .join(models.Intervention, models.Intervention.assigned_to_user_id == models.User.id)
        .filter(
            models.Intervention.student_id == student.student_id,
            models.Intervention.status.in_(("Planned", "In Progress")),
            models.User.is_active.is_(True),
            models.User.role == "teacher",
        )
        .all()
    )
    teacher_ids.extend(r[0] for r in assigned_rows)

    dept_teachers = (
        db.query(models.User.id)
        .filter(
            models.User.is_active.is_(True),
            models.User.role == "teacher",
            models.User.department == student.branch,
        )
        .all()
    )
    teacher_ids.extend(r[0] for r in dept_teachers)

    if not teacher_ids:
        general_teachers = (
            db.query(models.User.id)
            .filter(
                models.User.is_active.is_(True),
                models.User.role == "teacher",
                models.User.department.is_(None),
            )
            .all()
        )
        teacher_ids.extend(r[0] for r in general_teachers)

    return list(dict.fromkeys(teacher_ids))


def resolve_hod_recipients(db: Session, student: models.Student) -> list[int]:
    """Return deduplicated active HOD user_ids strictly scoped to the student's department."""
    hod_rows = (
        db.query(models.User.id)
        .filter(
            models.User.is_active.is_(True),
            models.User.role == "hod",
            models.User.department == student.branch,
        )
        .all()
    )
    return list(dict.fromkeys(r[0] for r in hod_rows))


def build_safe_push_payload(
    student: models.Student,
    week: int,
    alert_id: int | None = None,
    escalated: bool = False,
) -> dict:
    """Build privacy-preserving notification payload (never expose student name/marks/attendance in preview)."""
    if escalated:
        return {
            "title": "CAMPORA Escalated Academic Alert",
            "body": f"An unacknowledged High-risk alert in {student.branch} (Week {week}) has escalated for HOD review.",
            "url": f"/students/{student.student_id}",
            "tag": f"campora-escalation-{student.student_id}-w{week}",
            "alert_id": alert_id,
            "requireInteraction": True,
        }
    return {
        "title": "CAMPORA Urgent Academic Alert",
        "body": f"A student in {student.branch} (Week {week}) requires immediate review. Open CAMPORA to view details.",
        "url": f"/students/{student.student_id}",
        "tag": f"campora-high-risk-{student.student_id}-w{week}",
        "alert_id": alert_id,
        "requireInteraction": True,
    }


def _send_one(sub: models.PushSubscription, payload: dict) -> tuple[bool, int | None, str | None]:
    _, priv, claims_sub = get_vapid_config()
    if not priv or webpush is None:
        return False, None, "VAPID private key or pywebpush not configured"
    try:
        webpush(
            subscription_info={
                "endpoint": sub.endpoint,
                "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
            },
            data=json.dumps(payload),
            vapid_private_key=priv,
            vapid_claims={"sub": claims_sub},
            ttl=3600,
        )
        return True, 201, None
    except WebPushException as exc:
        status_code = getattr(getattr(exc, "response", None), "status_code", None)
        return False, status_code, _sanitize_error(str(exc))
    except Exception as exc:
        return False, None, _sanitize_error(str(exc))


def _enqueue_delivery(
    db: Session,
    alert_id: int,
    channel: str,
    recipient_user_id: int | None,
    subscription_id: int | None,
    stage: str | None = None,
) -> bool:
    if stage:
        key = f"{alert_id}:{channel}:{stage}:{recipient_user_id or 0}:{subscription_id or 0}"
    else:
        key = f"{alert_id}:{channel}:{recipient_user_id or 0}:{subscription_id or 0}"
    if db.query(models.NotificationDelivery.id).filter_by(delivery_key=key).first() is not None:
        return False
    db.add(
        models.NotificationDelivery(
            alert_id=alert_id,
            channel=channel,
            recipient_user_id=recipient_user_id,
            subscription_id=subscription_id,
            delivery_key=key,
            delivery_status="pending",
            attempts=0,
        )
    )
    return True


def enqueue_teacher_deliveries(
    db: Session,
    alert_id: int,
    student: models.Student,
    risk_score: float,
    include_email: bool = False,
) -> int:
    """Enqueue outbox deliveries for responsible teachers when a HIGH-risk alert (score >= 0.65) is created."""
    if float(risk_score) < HIGH_RISK_THRESHOLD:
        return 0
    added = 0
    teacher_ids = resolve_teacher_recipients(db, student)
    if teacher_ids and is_configured():
        subs = (
            db.query(models.PushSubscription)
            .filter(
                models.PushSubscription.user_id.in_(teacher_ids),
                models.PushSubscription.is_active.is_(True),
            )
            .all()
        )
        for sub in subs:
            if _enqueue_delivery(db, alert_id, "web_push", sub.user_id, sub.id):
                added += 1
    if include_email and (os.getenv("SMTP_HOST") and os.getenv("ALERT_TO")):
        if _enqueue_delivery(db, alert_id, "email", None, None):
            added += 1
    return added


def enqueue_hod_escalation_deliveries(
    db: Session,
    alert_id: int,
    student: models.Student,
    include_email: bool = False,
) -> int:
    """Enqueue outbox deliveries for authorized department HOD(s) on escalation."""
    added = 0
    hod_ids = resolve_hod_recipients(db, student)
    if hod_ids and is_configured():
        subs = (
            db.query(models.PushSubscription)
            .filter(
                models.PushSubscription.user_id.in_(hod_ids),
                models.PushSubscription.is_active.is_(True),
            )
            .all()
        )
        for sub in subs:
            if _enqueue_delivery(db, alert_id, "web_push", sub.user_id, sub.id):
                added += 1
    if include_email:
        if _enqueue_delivery(db, alert_id, "email", None, None, stage="escalation"):
            added += 1
    return added


def process_delivery_outbox(
    db: Session,
    now_dt: dt.datetime | None = None,
    send_email_fn=None,
    limit: int = 100,
) -> dict:
    """Atomically claim and process eligible pending/failed outbox deliveries with exponential backoff."""
    now_utc = _as_utc(now_dt) or models.now()
    max_attempts = get_max_attempts()
    base_sec = get_retry_base_seconds()

    # Recover stale 'processing' rows left behind by a crashed worker (>5 min old)
    stale_cutoff = now_utc - dt.timedelta(minutes=PROCESSING_STALE_MINUTES)
    stale_rows = (
        db.query(models.NotificationDelivery)
        .filter(
            models.NotificationDelivery.delivery_status == "processing",
            models.NotificationDelivery.updated_at <= stale_cutoff,
        )
        .all()
    )
    if stale_rows:
        for sr in stale_rows:
            sr.delivery_status = "failed"
            sr.last_error = "Recovered stale processing lock"
            sr.updated_at = now_utc
        db.commit()

    eligible_ids = [
        r[0]
        for r in db.query(models.NotificationDelivery.id)
        .filter(
            models.NotificationDelivery.delivery_status.in_(("pending", "failed")),
            models.NotificationDelivery.attempts < max_attempts,
            or_(
                models.NotificationDelivery.next_retry_at.is_(None),
                models.NotificationDelivery.next_retry_at <= now_utc,
            ),
        )
        .order_by(models.NotificationDelivery.id)
        .limit(limit)
        .all()
    ]

    sent = failed = deactivated = skipped = 0

    for did in eligible_ids:
        # Atomic claim so concurrent outbox workers never double-process the same delivery
        claim = db.execute(
            update(models.NotificationDelivery)
            .where(
                models.NotificationDelivery.id == did,
                models.NotificationDelivery.delivery_status.in_(("pending", "failed")),
                models.NotificationDelivery.attempts < max_attempts,
            )
            .values(delivery_status="processing", updated_at=now_utc)
        )
        db.commit()
        if claim.rowcount != 1:
            skipped += 1
            continue

        delivery = db.get(models.NotificationDelivery, did)
        if not delivery:
            continue
        alert = db.get(models.Alert, delivery.alert_id)
        st = db.get(models.Student, alert.student_id) if alert else None
        if not alert or not st:
            delivery.delivery_status = "failed"
            delivery.attempts = max_attempts
            delivery.next_retry_at = None
            delivery.last_error = "Alert or student record missing"
            delivery.updated_at = now_utc
            db.commit()
            failed += 1
            continue

        is_escalated = alert.escalation_status == "escalated"

        if delivery.channel == "web_push":
            if not is_configured():
                delivery.delivery_status = "failed"
                delivery.attempts = (delivery.attempts or 0) + 1
                delivery.last_error = "VAPID not configured"
                delivery.updated_at = now_utc
                if delivery.attempts < max_attempts:
                    delay = base_sec * (2 ** (delivery.attempts - 1))
                    delivery.next_retry_at = now_utc + dt.timedelta(seconds=delay)
                else:
                    delivery.next_retry_at = None
                db.commit()
                failed += 1
                continue

            sub = db.get(models.PushSubscription, delivery.subscription_id) if delivery.subscription_id else None
            if not sub or not sub.is_active:
                delivery.delivery_status = "failed"
                delivery.attempts = max_attempts
                delivery.next_retry_at = None
                delivery.last_error = "Subscription inactive or missing"
                delivery.updated_at = now_utc
                db.commit()
                failed += 1
                continue

            payload = build_safe_push_payload(st, alert.week, alert_id=alert.id, escalated=is_escalated)
            ok, status_code, err = _send_one(sub, payload)
            if ok:
                sub.failure_count = 0
                sub.last_error = None
                sub.updated_at = now_utc
                delivery.delivery_status = "sent"
                delivery.sent_at = now_utc
                delivery.attempts = (delivery.attempts or 0) + 1
                delivery.next_retry_at = None
                delivery.last_error = None
                delivery.updated_at = now_utc
                sent += 1
            elif status_code in (404, 410):
                sub.is_active = False
                sub.last_error = f"HTTP {status_code}: subscription expired or revoked"
                sub.updated_at = now_utc
                delivery.delivery_status = "failed"
                delivery.attempts = max_attempts
                delivery.next_retry_at = None
                delivery.last_error = sub.last_error
                delivery.updated_at = now_utc
                deactivated += 1
                failed += 1
            else:
                sub.failure_count = (sub.failure_count or 0) + 1
                sub.last_error = _sanitize_error(err) or "Push delivery failed"
                sub.updated_at = now_utc
                if sub.failure_count >= MAX_CONSECUTIVE_FAILURES:
                    sub.is_active = False
                    deactivated += 1
                delivery.delivery_status = "failed"
                delivery.attempts = (delivery.attempts or 0) + 1
                delivery.last_error = sub.last_error
                delivery.updated_at = now_utc
                if delivery.attempts < max_attempts:
                    delay = base_sec * (2 ** (delivery.attempts - 1))
                    delivery.next_retry_at = now_utc + dt.timedelta(seconds=delay)
                else:
                    delivery.next_retry_at = None
                failed += 1
            db.commit()

        elif delivery.channel == "email":
            is_escalation_email = ":escalation:" in (delivery.delivery_key or "")
            email_msg = (
                f"[ESCALATED TO {st.branch} HOD] Unacknowledged HIGH-risk alert #{alert.id} for week {alert.week}."
                if is_escalation_email
                else alert.message
            )
            ok = False
            err_msg = None
            if send_email_fn is not None:
                try:
                    res = send_email_fn(email_msg)
                    ok = True if res is None else bool(res)
                    if not ok:
                        err_msg = "Email delivery returned false"
                except Exception as exc:
                    err_msg = _sanitize_error(str(exc)) or "Email delivery failed"
            else:
                err_msg = "Email sender unavailable"

            if ok:
                delivery.delivery_status = "sent"
                delivery.sent_at = now_utc
                delivery.attempts = (delivery.attempts or 0) + 1
                delivery.next_retry_at = None
                delivery.last_error = None
                delivery.updated_at = now_utc
                sent += 1
            else:
                delivery.delivery_status = "failed"
                delivery.attempts = (delivery.attempts or 0) + 1
                delivery.last_error = err_msg
                delivery.updated_at = now_utc
                if delivery.attempts < max_attempts:
                    delay = base_sec * (2 ** (delivery.attempts - 1))
                    delivery.next_retry_at = now_utc + dt.timedelta(seconds=delay)
                else:
                    delivery.next_retry_at = None
                failed += 1
            db.commit()

    return {"sent": sent, "failed": failed, "deactivated": deactivated, "skipped": skipped}


def dispatch_high_risk_push(
    db: Session,
    student: models.Student,
    week: int,
    risk_score: float,
    alert_id: int | None = None,
    send_email_fn=None,
) -> dict:
    """Enqueue and immediately process teacher outbox deliveries for a newly created HIGH-risk alert."""
    if float(risk_score) < HIGH_RISK_THRESHOLD or alert_id is None:
        return {"sent": 0, "deactivated": 0, "failed": 0, "skipped": "below_high_threshold"}
    added = enqueue_teacher_deliveries(
        db,
        alert_id,
        student,
        risk_score,
        include_email=bool(send_email_fn is not None and os.getenv("SMTP_HOST") and os.getenv("ALERT_TO")),
    )
    if added == 0:
        return {"sent": 0, "deactivated": 0, "failed": 0}
    db.commit()
    return process_delivery_outbox(db, send_email_fn=send_email_fn)


def escalate_overdue_alerts(
    db: Session,
    now_dt: dt.datetime | None = None,
    send_email_fn=None,
) -> dict:
    """Atomically claim overdue unacknowledged alerts, enqueue HOD outbox rows, and process outbox."""
    now_utc = _as_utc(now_dt) or models.now()
    cutoff = now_utc - dt.timedelta(minutes=get_escalation_minutes())

    candidates = (
        db.query(models.Alert.id, models.Alert.created_at)
        .filter(
            models.Alert.acknowledged_at.is_(None),
            models.Alert.escalated_at.is_(None),
            models.Alert.escalation_status == "pending",
        )
        .order_by(models.Alert.id)
        .all()
    )

    escalated_count = 0
    include_email = bool(send_email_fn is not None and (os.getenv("SMTP_HOST") and os.getenv("ALERT_TO") or send_email_fn.__name__ != "send_email"))

    for alert_id, created_at in candidates:
        created_utc = _as_utc(created_at)
        if created_utc is None or created_utc > cutoff:
            continue

        # Atomic conditional claim: only ONE concurrent worker can transition pending -> escalated
        claim = db.execute(
            update(models.Alert)
            .where(
                models.Alert.id == alert_id,
                models.Alert.acknowledged_at.is_(None),
                models.Alert.escalated_at.is_(None),
                models.Alert.escalation_status == "pending",
            )
            .values(escalated_at=now_utc, escalation_status="escalated")
        )
        if claim.rowcount != 1:
            db.rollback()
            continue

        alert = db.get(models.Alert, alert_id)
        st = db.get(models.Student, alert.student_id) if alert else None
        if not alert or not st:
            db.rollback()
            continue

        db.add(models.AuditLog(
            username="system_scheduler",
            event="alert_escalated",
            detail=f"alert={alert.id} student={st.student_id} branch={st.branch} week={alert.week}"[:300],
        ))
        enqueue_hod_escalation_deliveries(db, alert.id, st, include_email=include_email)
        db.commit()
        escalated_count += 1

    outbox_res = process_delivery_outbox(db, now_dt=now_utc, send_email_fn=send_email_fn)
    return {
        "escalated": escalated_count,
        "push_sent": outbox_res["sent"],
        "push_deactivated": outbox_res["deactivated"],
        "push_failed": outbox_res["failed"],
        "outbox_sent": outbox_res["sent"],
        "outbox_failed": outbox_res["failed"],
    }
