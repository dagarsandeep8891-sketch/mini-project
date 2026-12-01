import os, smtplib, ssl
from email.message import EmailMessage
import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session
from . import models, predictor, push
from ml.features import FEATURES, add_trends

REQUIRED = ["student_id", "name", "branch", "semester", "week", "attendance_pct", "internal_marks",
            "assignment_completion", "quiz_avg", "lms_logins", "late_submissions", "prev_gpa", "backlogs", "study_hours"]
RANGES = {"semester": (1, 10), "week": (1, 20), "attendance_pct": (0, 100), "internal_marks": (0, 100),
          "assignment_completion": (0, 100), "quiz_avg": (0, 100), "lms_logins": (0, 60), "late_submissions": (0, 50),
          "prev_gpa": (0, 10), "backlogs": (0, 20), "study_hours": (0, 16)}
INT_COLS = ["semester", "week", "late_submissions", "backlogs"]
MIN_WEEK = 4          # the model works on mid-semester snapshots (week 4 onwards)


def validate_frame(df: pd.DataFrame):
    """Return (clean_df, errors[]) – errors are row-wise so teachers can fix their file."""
    df = df.copy()
    df.columns = [str(c).strip().lower() for c in df.columns]
    missing = [c for c in REQUIRED if c not in df.columns]
    if missing:
        return None, [dict(row=0, problem=f"Missing column(s): {', '.join(missing)}")]
    if len(df) == 0:
        return None, [dict(row=0, problem="Uploaded file contains no student data rows")]
    errors, good = [], []
    for i, r in df[REQUIRED].iterrows():
        row_no = i + 2  # header is row 1
        probs = []
        sid = str(r["student_id"]).strip()
        if not sid or sid.lower() == "nan":
            probs.append("student_id is empty")
        vals = {}
        for c in RANGES:
            try:
                v = float(r[c])
                if v != v:
                    raise ValueError
            except (TypeError, ValueError):
                probs.append(f"{c} must be a number")
                continue
            lo, hi = RANGES[c]
            if not lo <= v <= hi:
                probs.append(f"{c}={v:g} outside {lo}–{hi}")
            vals[c] = int(v) if c in INT_COLS else v
        if str(r["branch"]).strip() in ("", "nan"):
            probs.append("branch is empty")
        if probs:
            errors.append(dict(row=row_no, problem="; ".join(probs)))
        else:
            good.append(dict(student_id=sid, name=str(r["name"]).strip() or sid, branch=str(r["branch"]).strip().upper(), **vals))
    return pd.DataFrame(good), errors


def ingest(db: Session, df: pd.DataFrame):
    records = df.to_dict("records")
    if not records:
        return 0
    sids = list({r["student_id"] for r in records})
    existing_students = {
        s.student_id: s
        for s in db.query(models.Student).filter(models.Student.student_id.in_(sids)).all()
    }
    existing_snaps = {
        (s.student_id, s.week): s
        for s in db.query(models.Snapshot).filter(models.Snapshot.student_id.in_(sids)).all()
    }

    ok = 0
    for r in records:
        sid = r["student_id"]
        st = existing_students.get(sid)
        if not st:
            st = models.Student(student_id=sid, name=r["name"], branch=r["branch"], semester=r["semester"])
            db.add(st)
            existing_students[sid] = st
        else:
            st.name, st.branch, st.semester = r["name"], r["branch"], r["semester"]

        wk = int(r["week"])
        data = {k: r[k] for k in REQUIRED if k not in ("student_id", "name", "branch", "semester")}
        snap = existing_snaps.get((sid, wk))
        if snap:
            for k, v in data.items():
                setattr(snap, k, v)
        else:
            snap = models.Snapshot(student_id=sid, **data)
            db.add(snap)
            existing_snaps[(sid, wk)] = snap
        ok += 1
    db.commit()
    return ok


def snapshots_frame(db: Session, only=None) -> pd.DataFrame:
    stmt = select(
        models.Snapshot.student_id,
        models.Snapshot.week,
        models.Snapshot.attendance_pct,
        models.Snapshot.internal_marks,
        models.Snapshot.assignment_completion,
        models.Snapshot.quiz_avg,
        models.Snapshot.lms_logins,
        models.Snapshot.late_submissions,
        models.Snapshot.prev_gpa,
        models.Snapshot.backlogs,
        models.Snapshot.study_hours,
        models.Student.branch,
    ).join(models.Student, models.Snapshot.student_id == models.Student.student_id)
    if only is not None:
        sids = list(set(only))
        if not sids:
            return pd.DataFrame()
        stmt = stmt.filter(models.Snapshot.student_id.in_(sids))
    rows = db.execute(stmt).mappings().all()
    return pd.DataFrame(rows)


def run_predictions(db: Session, notify=True, only=None):
    """Score student-weeks from week 4 onwards (all students, or only the ids in `only`), store results, raise alerts."""
    df = snapshots_frame(db, only=only)
    if df.empty:
        return dict(predicted=0, high=0, moderate=0, low=0, alerts=0)
    df = add_trends(df)
    df = df[df.week >= MIN_WEEK].reset_index(drop=True)
    if df.empty:
        return dict(predicted=0, high=0, moderate=0, low=0, alerts=0)

    scores = predictor.predict_scores(df)
    low_max, _ = predictor.get_thresholds()

    pred_q = db.query(models.Prediction)
    alert_q = db.query(models.Alert.student_id, models.Alert.week)
    st_q = db.query(models.Student)
    if only is not None:
        sids = list(set(only))
        pred_q = pred_q.filter(models.Prediction.student_id.in_(sids))
        alert_q = alert_q.filter(models.Alert.student_id.in_(sids))
        st_q = st_q.filter(models.Student.student_id.in_(sids))

    existing = {(p.student_id, p.week): p for p in pred_q.all()}
    have = {(sid, wk) for sid, wk in alert_q.all()}
    students = {s.student_id: s for s in st_q.all()}

    # Compute SHAP only for rows that are new, changed, or flagged without cached drivers
    small_batch = len(df) <= 10
    need_shap = []
    for i in range(len(df)):
        sid = df.at[i, "student_id"]
        wk = int(df.at[i, "week"])
        sc = round(float(scores[i]), 4)
        lvl = predictor.level_for(float(scores[i]))
        flagged = float(scores[i]) >= low_max or small_batch
        p = existing.get((sid, wk))
        if p is None or p.risk_score != sc or p.level != lvl or (flagged and not p.drivers):
            if flagged:
                need_shap.append(i)

    explained = predictor.explain_indices(df, scores, np.asarray(need_shap, dtype=int))

    new_alerts = 0
    levels = {}
    drivers_by_key = {}
    for i in range(len(df)):
        sid = df.at[i, "student_id"]
        wk = int(df.at[i, "week"])
        key = (sid, wk)
        sc = round(float(scores[i]), 4)
        lvl = predictor.level_for(float(scores[i]))
        p = existing.get(key)
        if i in explained:
            drv = explained[i]
        elif p is not None and p.risk_score == sc and p.level == lvl:
            drv = p.drivers or []
        else:
            drv = []

        if p is not None:
            if p.risk_score != sc or p.level != lvl or p.drivers != drv:
                p.risk_score, p.level, p.drivers = sc, lvl, drv
        else:
            p = models.Prediction(student_id=sid, week=wk, risk_score=sc, level=lvl, drivers=drv)
            db.add(p)
            existing[key] = p
        levels[key] = lvl
        drivers_by_key[key] = drv

    # early alerts: student turns High after not being High the previous week
    for (sid, wk), lvl in sorted(levels.items(), key=lambda kv: kv[0][1]):
        if lvl == "High" and levels.get((sid, wk - 1)) != "High" and (sid, wk) not in have:
            have.add((sid, wk))
            top = ""
            drv = drivers_by_key.get((sid, wk), [])
            if drv:
                top = f" Main driver: {drv[0]['label']}."
            st_obj = students.get(sid)
            st_name = st_obj.name if st_obj else sid
            msg = f"{st_name} ({sid}) moved to HIGH risk in week {wk}.{top}"
            alert_row = models.Alert(student_id=sid, week=wk, message=msg)
            db.add(alert_row)
            new_alerts += 1
            if notify:
                if st_obj is not None:
                    try:
                        db.flush()
                        push.dispatch_high_risk_push(
                            db,
                            st_obj,
                            wk,
                            float(existing[(sid, wk)].risk_score),
                            alert_id=alert_row.id,
                            send_email_fn=send_email,
                        )
                    except Exception:
                        pass
                if not (os.getenv("SMTP_HOST") and os.getenv("ALERT_TO")):
                    send_email(msg)
    db.commit()

    c = {"High": 0, "Moderate": 0, "Low": 0}
    latest = {}
    for (sid, wk), lvl in levels.items():
        if sid not in latest or wk > latest[sid][0]:
            latest[sid] = (wk, lvl)
    for _, lvl in latest.values():
        c[lvl] += 1
    return dict(predicted=len(df), high=c["High"], moderate=c["Moderate"], low=c["Low"], alerts=new_alerts)


def send_email(body: str):
    """Optional e-mail alert. Active only when SMTP_HOST and ALERT_TO are set in the environment."""
    host, to = os.getenv("SMTP_HOST"), os.getenv("ALERT_TO")
    if not host or not to:
        return
    try:
        msg = EmailMessage()
        msg["Subject"], msg["From"], msg["To"] = "Early-warning alert", os.getenv("SMTP_FROM", "alerts@localhost"), to
        msg.set_content(body)
        with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=5) as s:
            s.starttls(context=ssl.create_default_context())
            if os.getenv("SMTP_USER"):
                s.login(os.getenv("SMTP_USER"), os.getenv("SMTP_PASSWORD", ""))
            s.send_message(msg)
    except Exception:
        pass  # alerts on the dashboard still work if mail fails


def audit(db: Session, username: str, event: str, detail: str = ""):
    db.add(models.AuditLog(username=username, event=event, detail=detail[:300]))
    db.commit()
