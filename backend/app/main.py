import hmac, io, os, threading, time, datetime as dt
from collections import Counter
from contextlib import asynccontextmanager
import pandas as pd
from fastapi import FastAPI, Depends, Header, HTTPException, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.orm import Session
from . import models, schemas, services, predictor, push
from .database import Base, SessionLocal, engine, get_db, get_db_backend
from .security import (
    verify_password,
    hash_password,
    make_token,
    current_user,
    staff,
    admin_only,
    assert_department_access,
    VALID_ROLES,
)
from . import university

Base.metadata.create_all(engine)


def _escalation_worker(stop_event: threading.Event, poll_seconds: int):
    while not stop_event.is_set():
        db = SessionLocal()
        try:
            push.escalate_overdue_alerts(db, send_email_fn=services.send_email)
        except Exception:
            pass
        finally:
            db.close()
        stop_event.wait(poll_seconds)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop_event = threading.Event()
    worker = None
    if not os.getenv("PYTEST_CURRENT_TEST") and os.getenv("DISABLE_ESCALATION_SCHEDULER") != "1":
        try:
            poll_sec = max(10, int(os.getenv("ESCALATION_POLL_SECONDS", "60")))
        except ValueError:
            poll_sec = 60
        worker = threading.Thread(
            target=_escalation_worker,
            args=(stop_event, poll_sec),
            daemon=True,
            name="campora-alert-escalation",
        )
        worker.start()
    try:
        yield
    finally:
        stop_event.set()
        if worker is not None:
            worker.join(timeout=2)


app = FastAPI(title="CAMPORA – Intelligent Campus Management System", version="2.0", lifespan=lifespan)
_cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
_cors_origins = [o.strip().rstrip("/") for o in _cors_raw.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(university.router)



# ---------- helpers ----------
def latest_predictions(db: Session):
    """Latest prediction per student, plus the one before it (for 'change')."""
    rows = db.query(models.Prediction).order_by(models.Prediction.student_id, models.Prediction.week).all()
    by = {}
    for p in rows:
        by.setdefault(p.student_id, []).append(p)
    return by


def row_for(st, preds):
    last = preds[-1]
    prev = preds[-2] if len(preds) > 1 else None
    return dict(student_id=st.student_id, name=st.name, branch=st.branch, semester=st.semester, week=last.week,
                risk_score=last.risk_score, level=last.level,
                change=round(last.risk_score - prev.risk_score, 3) if prev else 0.0,
                top_driver=last.drivers[0]["label"] if last.drivers else "—")


# ---------- auth ----------
@app.post("/api/auth/login")
def login(body: schemas.LoginIn, db: Session = Depends(get_db)):
    u = db.query(models.User).filter_by(username=body.username.strip()).first()
    if not u or not verify_password(body.password, u.password_hash):
        services.audit(db, body.username[:50], "login_failed")
        raise HTTPException(401, "Incorrect username or password")
    if not u.is_active:
        services.audit(db, u.username, "login_disabled")
        raise HTTPException(403, "Account is disabled. Contact administrator.")
    services.audit(db, u.username, "login")
    return dict(
        token=make_token(u),
        role=u.role,
        name=u.full_name,
        student_id=u.student_id,
        department=u.department,
    )


@app.get("/api/me")
def me(u: models.User = Depends(current_user)):
    return dict(
        username=u.username,
        name=u.full_name,
        role=u.role,
        student_id=u.student_id,
        department=u.department,
        is_active=u.is_active,
    )


# ---------- dashboard ----------
@app.get("/api/summary")
def summary(db: Session = Depends(get_db), u=Depends(staff)):
    by = latest_predictions(db)
    st_query = db.query(models.Student)
    if u.role == "hod":
        assert_department_access(u, u.department)
        st_query = st_query.filter(models.Student.branch == u.department)
    students = {s.student_id: s for s in st_query.all()}
    latest = [row_for(students[sid], p) for sid, p in by.items() if sid in students]
    counts = Counter(r["level"] for r in latest)
    # weekly trend of the class
    allp = [p for sid, ps in by.items() if sid in students for p in ps]
    weeks = {}
    for p in allp:
        w = weeks.setdefault(p.week, dict(week=p.week, scores=[], High=0, Moderate=0, Low=0))
        w["scores"].append(p.risk_score)
        w[p.level] += 1
    trend = [dict(week=w["week"], avg_risk=round(sum(w["scores"]) / len(w["scores"]), 3), High=w["High"], Moderate=w["Moderate"], Low=w["Low"])
             for w in sorted(weeks.values(), key=lambda x: x["week"])]
    br = {}
    for r in latest:
        b = br.setdefault(r["branch"], dict(branch=r["branch"], n=0, total=0.0, high=0))
        b["n"] += 1; b["total"] += r["risk_score"]; b["high"] += r["level"] == "High"
    by_branch = [dict(branch=b["branch"], students=b["n"], avg_risk=round(b["total"] / b["n"], 3), high=b["high"]) for b in br.values()]
    drivers = Counter()
    for sid, ps in by.items():
        if sid in students and ps[-1].level != "Low":
            for d in ps[-1].drivers[:2]:
                drivers[d["label"]] += 1
    n = len(latest)
    dept_sids = set(students.keys())
    unread_q = db.query(models.Alert).filter_by(is_read=False)
    open_int_q = db.query(models.Intervention).filter(models.Intervention.status != "Done")
    if u.role == "hod":
        unread_q = unread_q.filter(models.Alert.student_id.in_(dept_sids)) if dept_sids else unread_q.filter(False)
        open_int_q = open_int_q.filter(models.Intervention.student_id.in_(dept_sids)) if dept_sids else open_int_q.filter(False)
    return dict(
        total=n, week=max((r["week"] for r in latest), default=0),
        counts=dict(High=counts["High"], Moderate=counts["Moderate"], Low=counts["Low"]),
        avg_risk=round(sum(r["risk_score"] for r in latest) / n, 3) if n else 0,
        trend=trend, by_branch=sorted(by_branch, key=lambda x: x["branch"]),
        top_drivers=[dict(label=k, count=v) for k, v in drivers.most_common(6)],
        unread_alerts=unread_q.count(),
        open_interventions=open_int_q.count(),
        watchlist=sorted([r for r in latest if r["level"] == "High"], key=lambda r: -r["risk_score"])[:6])


@app.get("/api/students")
def students(level: str | None = None, branch: str | None = None, q: str | None = None,
             db: Session = Depends(get_db), u=Depends(staff)):
    if u.role == "hod":
        if branch:
            assert_department_access(u, branch)
        else:
            assert_department_access(u, u.department)
        effective_branch = u.department
    else:
        effective_branch = branch

    by = latest_predictions(db)
    out = []
    all_students = db.query(models.Student).all()
    for st in all_students:
        if st.student_id not in by:
            continue
        r = row_for(st, by[st.student_id])
        if level and r["level"] != level: continue
        if effective_branch and r["branch"] != effective_branch: continue
        if q and q.lower() not in (r["name"] + r["student_id"]).lower(): continue
        out.append(r)
    out.sort(key=lambda r: -r["risk_score"])
    branches = [u.department] if u.role == "hod" and u.department else sorted({s.branch for s in all_students})
    return dict(items=out, branches=branches)


@app.get("/api/students/{sid}")
def student_detail(sid: str, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    if u.role == "parent":
        raise HTTPException(403, "Parents must use dedicated parent endpoints")
    if u.role == "student" and u.student_id != sid:
        raise HTTPException(403, "Students can only view their own profile")
    st = db.get(models.Student, sid)
    if not st:
        raise HTTPException(404, "Student not found")
    if u.role == "hod":
        assert_department_access(u, st.branch)
    snaps = db.query(models.Snapshot).filter_by(student_id=sid).order_by(models.Snapshot.week).all()
    preds = db.query(models.Prediction).filter_by(student_id=sid).order_by(models.Prediction.week).all()
    pmap = {p.week: p for p in preds}
    history = [dict(week=s.week, attendance=s.attendance_pct, marks=s.internal_marks, assignments=s.assignment_completion,
                    quiz=s.quiz_avg, risk=pmap[s.week].risk_score if s.week in pmap else None) for s in snaps]
    latest = snaps[-1] if snaps else None
    inter = []
    if u.role != "student":
        rows = db.query(models.Intervention).filter_by(student_id=sid).order_by(models.Intervention.id.desc()).all()
        assignee_ids = {i.assigned_to_user_id for i in rows if i.assigned_to_user_id is not None}
        assignees = {
            usr.id: usr.full_name
            for usr in db.query(models.User).filter(models.User.id.in_(assignee_ids)).all()
        } if assignee_ids else {}
        inter = [
            dict(
                id=i.id,
                action=i.action,
                status=i.status,
                priority=i.priority or "Medium",
                assigned_to_user_id=i.assigned_to_user_id,
                assigned_to_name=assignees.get(i.assigned_to_user_id) if i.assigned_to_user_id else None,
                due_date=i.due_date.isoformat() if i.due_date else None,
                outcome=i.outcome,
                teacher=i.teacher,
                created=i.created_at.strftime("%d %b %Y"),
                updated_at=i.updated_at.isoformat() if i.updated_at else None,
            )
            for i in rows
        ]
    means = predictor.load()["means"]
    return dict(
        profile=dict(student_id=st.student_id, name=st.name, branch=st.branch, semester=st.semester),
        prediction=dict(week=preds[-1].week, risk_score=preds[-1].risk_score, level=preds[-1].level, drivers=preds[-1].drivers) if preds else None,
        latest=dict(attendance=latest.attendance_pct, marks=latest.internal_marks, assignments=latest.assignment_completion,
                    quiz=latest.quiz_avg, lms=latest.lms_logins, late=latest.late_submissions, gpa=latest.prev_gpa,
                    backlogs=latest.backlogs, study=latest.study_hours) if latest else None,
        class_avg=dict(attendance=means["attendance_pct"], marks=means["internal_marks"], assignments=means["assignment_completion"], quiz=means["quiz_avg"]),
        history=history, interventions=inter)


# ---------- data upload & prediction ----------
@app.get("/api/template.csv", response_class=PlainTextResponse)
def template():
    head = ",".join(services.REQUIRED)
    rows = ["S9001,Asha Verma,CSE,5,6,82.5,64,88,60,7.5,1,7.2,0,2.5",
            "S9002,Rohit Yadav,ECE,5,6,58,41,55,38,2.5,5,5.4,2,1.0",
            "S9003,Meera Jain,IT,3,6,91,78,95,72,9.0,0,8.1,0,3.0"]
    return "\n".join([head] + rows) + "\n"


@app.post("/api/upload")
async def upload(file: UploadFile = File(...), db: Session = Depends(get_db), u=Depends(staff)):
    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 5 MB)")
    name = (file.filename or "").lower()
    try:
        df = pd.read_excel(io.BytesIO(raw)) if name.endswith((".xlsx", ".xls")) else pd.read_csv(io.BytesIO(raw))
    except Exception:
        raise HTTPException(400, "Could not read the file. Upload a .csv or .xlsx using the template.")
    clean, errors = services.validate_frame(df)
    if clean is None:
        raise HTTPException(400, errors[0]["problem"])
    if u.role == "hod" and len(clean):
        for br in clean["branch"].unique():
            assert_department_access(u, br)
    ok = services.ingest(db, clean) if len(clean) else 0
    res = services.run_predictions(db, only=set(clean.student_id)) if ok else None
    services.audit(db, u.username, "upload", f"{file.filename}: {ok} ok, {len(errors)} failed")
    return dict(rows_ok=ok, rows_failed=len(errors), errors=errors[:50], predictions=res)


@app.post("/api/predict")
def predict(db: Session = Depends(get_db), u=Depends(staff)):
    t = time.time()
    res = services.run_predictions(db)
    services.audit(db, u.username, "predict", f"{res['predicted']} rows")
    return dict(**res, seconds=round(time.time() - t, 2))


@app.post("/api/predict/individual")
def predict_individual(body: schemas.IndividualPredictionIn):
    """Public, no-login endpoint allowing any individual student to compute their estimated academic risk."""
    from ml.features import FEATURES
    row_data = {
        "attendance_pct": float(body.attendance_pct),
        "internal_marks": float(body.internal_marks),
        "assignment_completion": float(body.assignment_completion),
        "quiz_avg": float(body.quiz_avg),
        "lms_logins": float(body.lms_logins),
        "late_submissions": int(body.late_submissions),
        "prev_gpa": float(body.prev_gpa),
        "backlogs": int(body.backlogs),
        "study_hours": float(body.study_hours),
        "attendance_trend": float(body.attendance_trend if body.attendance_trend is not None else 0.0),
        "marks_trend": float(body.marks_trend if body.marks_trend is not None else 0.0),
    }
    df = pd.DataFrame([row_data])[FEATURES]
    scores, drivers_list = predictor.score_frame(df)
    score = float(scores[0])
    level = predictor.level_for(score)
    drivers = drivers_list[0] if drivers_list else []
    
    # If no risk driver exceeded threshold (common for Low risk), offer positive guidance
    if not drivers:
        drivers = [
            dict(
                feature="consistency",
                label="Steady Academic Indicators",
                value=f"{score*100:.1f}% risk",
                typical="Low Risk (<35%)",
                impact=0.0,
                action="Your entered metrics are within healthy ranges. Maintain your regular study hours and active class participation."
            )
        ]

    bundle = predictor.load()
    low_max, high_min = predictor.get_thresholds()
    return dict(
        risk_score=round(score, 4),
        risk_percentage=round(score * 100, 1),
        level=level,
        is_flagged=score >= low_max,
        threshold=low_max,
        high_threshold=high_min,
        drivers=drivers,
        model_name=bundle.get("name", "Tree Ensemble"),
        disclaimer="This is an automated educational estimate based on simulated student trajectory patterns. It is not an absolute prediction or guarantee of your future academic outcome.",
        data_notice="The underlying model is trained on simulated data for demonstration and early warning exploration."
    )



# ---------- interventions & alerts ----------
ELIGIBLE_ASSIGNEE_ROLES = ("teacher", "hod", "admin")


def _validate_assignee(db: Session, assigned_to_user_id: int | None, actor):
    if assigned_to_user_id is None:
        return None
    assignee = db.get(models.User, assigned_to_user_id)
    if not assignee or not assignee.is_active:
        raise HTTPException(400, "Assigned user not found or inactive")
    if assignee.role not in ELIGIBLE_ASSIGNEE_ROLES:
        raise HTTPException(400, "Assigned user must be a teacher, hod, or admin")
    if actor.role == "hod" and assignee.department and assignee.department != actor.department:
        raise HTTPException(403, "HOD cannot assign interventions to another department")
    return assignee


@app.post("/api/interventions", status_code=201)
def add_intervention(body: schemas.InterventionIn, db: Session = Depends(get_db), u=Depends(staff)):
    st = db.get(models.Student, body.student_id)
    if not st:
        raise HTTPException(404, "Student not found")
    if u.role == "hod":
        assert_department_access(u, st.branch)
    _validate_assignee(db, body.assigned_to_user_id, u)
    i = models.Intervention(
        student_id=body.student_id,
        teacher=u.full_name,
        assigned_to_user_id=body.assigned_to_user_id,
        action=body.action.strip(),
        priority=body.priority,
        due_date=body.due_date,
    )
    db.add(i); db.commit()
    services.audit(db, u.username, "intervention", body.student_id)
    return dict(
        id=i.id,
        status=i.status,
        priority=i.priority,
        assigned_to_user_id=i.assigned_to_user_id,
        due_date=i.due_date.isoformat() if i.due_date else None,
    )


@app.patch("/api/interventions/{iid}")
def update_intervention(iid: int, body: schemas.InterventionUpdate, db: Session = Depends(get_db), u=Depends(staff)):
    i = db.get(models.Intervention, iid)
    if not i:
        raise HTTPException(404, "Not found")
    if u.role == "hod":
        st = db.get(models.Student, i.student_id)
        assert_department_access(u, st.branch if st else None)
    if body.status is not None:
        if body.status not in schemas.VALID_INTERVENTION_STATUSES:
            raise HTTPException(400, "Status must be Planned, In Progress, or Done")
        i.status = body.status
    if body.outcome is not None:
        i.outcome = body.outcome
    if "assigned_to_user_id" in body.model_fields_set:
        _validate_assignee(db, body.assigned_to_user_id, u)
        i.assigned_to_user_id = body.assigned_to_user_id
    if "due_date" in body.model_fields_set:
        i.due_date = body.due_date
    if body.priority is not None:
        i.priority = body.priority
    i.updated_at = models.now()
    db.commit()
    return dict(
        ok=True,
        status=i.status,
        priority=i.priority,
        assigned_to_user_id=i.assigned_to_user_id,
        due_date=i.due_date.isoformat() if i.due_date else None,
        updated_at=i.updated_at.isoformat() if i.updated_at else None,
    )


def _as_utc(d: dt.datetime | None) -> dt.datetime | None:
    if d is None:
        return None
    return d.replace(tzinfo=dt.timezone.utc) if d.tzinfo is None else d.astimezone(dt.timezone.utc)


@app.get("/api/interventions/analytics")
def intervention_analytics(db: Session = Depends(get_db), u=Depends(staff)):
    st_q = db.query(models.Student)
    if u.role == "hod":
        assert_department_access(u, u.department)
        st_q = st_q.filter(models.Student.branch == u.department)
    dept_sids = {s.student_id for s in st_q.all()}

    q = db.query(models.Intervention)
    if u.role == "hod":
        q = q.filter(models.Intervention.student_id.in_(dept_sids)) if dept_sids else q.filter(False)
    items = q.order_by(models.Intervention.id.desc()).all()

    by_status = {s: 0 for s in schemas.VALID_INTERVENTION_STATUSES}
    by_priority = {p: 0 for p in schemas.VALID_INTERVENTION_PRIORITIES}
    outcomes_logged = 0
    outcome_samples = []
    intervened_sids = set()

    for i in items:
        by_status[i.status] = by_status.get(i.status, 0) + 1
        by_priority[i.priority or "Medium"] = by_priority.get(i.priority or "Medium", 0) + 1
        intervened_sids.add(i.student_id)
        out_txt = (i.outcome or "").strip()
        if out_txt:
            outcomes_logged += 1
            if len(outcome_samples) < 5:
                outcome_samples.append(dict(id=i.id, student_id=i.student_id, action=i.action, outcome=out_txt, status=i.status))

    total = len(items)
    completion_rate = round(by_status["Done"] / total, 3) if total else 0.0

    risk_breakdown = {"High": 0, "Moderate": 0, "Low": 0, "Unknown": 0}
    comparable_interventions = 0
    excluded_reasons = {
        "missing_pre_prediction": 0,
        "missing_post_prediction": 0,
        "no_comparable_predictions": 0,
    }
    student_earliest_comparable = {}

    if intervened_sids:
        preds = (
            db.query(models.Prediction)
            .filter(models.Prediction.student_id.in_(intervened_sids))
            .order_by(models.Prediction.created_at, models.Prediction.week)
            .all()
        )
        by_sid = {}
        for p in preds:
            by_sid.setdefault(p.student_id, []).append(p)

        for sid in intervened_sids:
            ps = sorted(by_sid.get(sid, []), key=lambda p: p.week)
            if not ps:
                risk_breakdown["Unknown"] += 1
            else:
                risk_breakdown[ps[-1].level] = risk_breakdown.get(ps[-1].level, 0) + 1

        # Anchor each intervention to its created_at timestamp
        for i in sorted(items, key=lambda x: (_as_utc(x.created_at) or dt.datetime.min.replace(tzinfo=dt.timezone.utc), x.id)):
            i_ts = _as_utc(i.created_at)
            ps_dated = [p for p in by_sid.get(i.student_id, []) if _as_utc(p.created_at) is not None]
            if not i_ts or not ps_dated:
                excluded_reasons["no_comparable_predictions"] += 1
                continue
            pre_preds = sorted(
                [p for p in ps_dated if _as_utc(p.created_at) < i_ts],
                key=lambda p: (_as_utc(p.created_at), p.week),
            )
            post_preds = sorted(
                [p for p in ps_dated if _as_utc(p.created_at) > i_ts],
                key=lambda p: (_as_utc(p.created_at), p.week),
            )
            if not pre_preds and not post_preds:
                excluded_reasons["no_comparable_predictions"] += 1
                continue
            if not pre_preds:
                excluded_reasons["missing_pre_prediction"] += 1
                continue
            if not post_preds:
                excluded_reasons["missing_post_prediction"] += 1
                continue

            comparable_interventions += 1
            # Deduplicate per student using the earliest comparable intervention to avoid double-counting
            if i.student_id not in student_earliest_comparable:
                baseline = pre_preds[-1]
                post_obs = post_preds[-1]
                student_earliest_comparable[i.student_id] = post_obs.risk_score - baseline.risk_score

    comparable_deltas = list(student_earliest_comparable.values())
    excluded_interventions = sum(excluded_reasons.values())

    return dict(
        total=total,
        by_status=by_status,
        by_priority=by_priority,
        completion_rate=completion_rate,
        outcomes_logged=outcomes_logged,
        outcome_samples=outcome_samples,
        risk_level_breakdown=risk_breakdown,
        pre_post_risk=dict(
            comparable_students=len(comparable_deltas),
            comparable_interventions=comparable_interventions,
            excluded_interventions=excluded_interventions,
            excluded_reasons=excluded_reasons,
            avg_risk_delta=round(sum(comparable_deltas) / len(comparable_deltas), 4) if comparable_deltas else None,
            note="Observed pre/post risk score difference is correlational only and does not prove intervention causation or effectiveness.",
        ),
    )


@app.get("/api/interventions/assignees")
def intervention_assignees(db: Session = Depends(get_db), u=Depends(staff)):
    q = (
        db.query(models.User)
        .filter(models.User.is_active.is_(True), models.User.role.in_(ELIGIBLE_ASSIGNEE_ROLES))
        .order_by(models.User.full_name)
    )
    rows = q.all()
    if u.role == "hod":
        assert_department_access(u, u.department)
        rows = [usr for usr in rows if not usr.department or usr.department == u.department]
    return [
        dict(id=usr.id, name=usr.full_name, role=usr.role, department=usr.department)
        for usr in rows
    ]


@app.get("/api/interventions")
def list_interventions(status: str | None = None, student_id: str | None = None, db: Session = Depends(get_db), u=Depends(staff)):
    if status and status not in schemas.VALID_INTERVENTION_STATUSES:
        raise HTTPException(400, "Status must be Planned, In Progress, or Done")
    st_q = db.query(models.Student)
    if u.role == "hod":
        assert_department_access(u, u.department)
        st_q = st_q.filter(models.Student.branch == u.department)
    names = {s.student_id: s.name for s in st_q.all()}
    q = db.query(models.Intervention).order_by(models.Intervention.id.desc())
    if u.role == "hod":
        q = q.filter(models.Intervention.student_id.in_(names.keys())) if names else q.filter(False)
    if status:
        q = q.filter(models.Intervention.status == status)
    if student_id:
        if u.role == "hod" and student_id not in names:
            raise HTTPException(403, "Access denied for another department")
        q = q.filter(models.Intervention.student_id == student_id)
    rows = q.all()
    assignee_ids = {i.assigned_to_user_id for i in rows if i.assigned_to_user_id is not None}
    assignees = {
        usr.id: usr.full_name
        for usr in db.query(models.User).filter(models.User.id.in_(assignee_ids)).all()
    } if assignee_ids else {}
    return [dict(
        id=i.id,
        student_id=i.student_id,
        student=names.get(i.student_id, ""),
        action=i.action,
        status=i.status,
        priority=i.priority or "Medium",
        assigned_to_user_id=i.assigned_to_user_id,
        assigned_to_name=assignees.get(i.assigned_to_user_id) if i.assigned_to_user_id else None,
        due_date=i.due_date.isoformat() if i.due_date else None,
        outcome=i.outcome,
        teacher=i.teacher,
        created=i.created_at.strftime("%d %b %Y"),
        updated_at=i.updated_at.isoformat() if i.updated_at else None,
    ) for i in rows]


@app.get("/api/alerts")
def alerts(unread_only: bool = False, db: Session = Depends(get_db), u=Depends(staff)):
    q = db.query(models.Alert)
    if u.role == "hod":
        assert_department_access(u, u.department)
        dept_sids = [s.student_id for s in db.query(models.Student).filter_by(branch=u.department).all()]
        q = q.filter(models.Alert.student_id.in_(dept_sids)) if dept_sids else q.filter(False)
    if unread_only:
        q = q.filter(models.Alert.is_read == False)
    rows = q.order_by(models.Alert.is_read, models.Alert.week.desc(), models.Alert.id.desc()).limit(100).all()
    ack_ids = {a.acknowledged_by_user_id for a in rows if a.acknowledged_by_user_id is not None}
    ack_users = {
        usr.id: usr.full_name
        for usr in db.query(models.User).filter(models.User.id.in_(ack_ids)).all()
    } if ack_ids else {}
    alert_ids = [a.id for a in rows]
    deliveries_by_alert: dict[int, list[str]] = {}
    if alert_ids:
        for aid, st_val in (
            db.query(models.NotificationDelivery.alert_id, models.NotificationDelivery.delivery_status)
            .filter(models.NotificationDelivery.alert_id.in_(alert_ids))
            .all()
        ):
            deliveries_by_alert.setdefault(aid, []).append(st_val)

    def _delivery_summary(aid: int) -> dict:
        statuses = deliveries_by_alert.get(aid, [])
        if not statuses:
            return dict(total=0, sent=0, pending=0, failed=0, status="none")
        sent_c = sum(1 for s in statuses if s == "sent")
        pend_c = sum(1 for s in statuses if s in ("pending", "processing"))
        fail_c = sum(1 for s in statuses if s == "failed")
        if sent_c == len(statuses):
            overall = "sent"
        elif sent_c > 0 and (fail_c > 0 or pend_c > 0):
            overall = "partial"
        elif fail_c == len(statuses):
            overall = "failed"
        else:
            overall = "pending"
        return dict(total=len(statuses), sent=sent_c, pending=pend_c, failed=fail_c, status=overall)

    return [
        dict(
            id=a.id,
            student_id=a.student_id,
            week=a.week,
            message=a.message,
            is_read=a.is_read,
            acknowledged_at=a.acknowledged_at.isoformat() if a.acknowledged_at else None,
            acknowledged_by_user_id=a.acknowledged_by_user_id,
            acknowledged_by_name=ack_users.get(a.acknowledged_by_user_id) if a.acknowledged_by_user_id else None,
            escalated_at=a.escalated_at.isoformat() if a.escalated_at else None,
            escalation_status=a.escalation_status or "pending",
            delivery_summary=_delivery_summary(a.id),
            created=a.created_at.strftime("%d %b %Y"),
        )
        for a in rows
    ]


@app.patch("/api/alerts/{alert_id}/read")
def read_alert(alert_id: int, db: Session = Depends(get_db), u=Depends(staff)):
    a = db.get(models.Alert, alert_id)
    if not a:
        raise HTTPException(404, "Alert not found")
    if u.role == "hod":
        st = db.get(models.Student, a.student_id)
        assert_department_access(u, st.branch if st else None)
    a.is_read = True
    db.commit()
    return dict(ok=True, id=a.id, is_read=a.is_read)


@app.post("/api/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    a = db.get(models.Alert, alert_id)
    if not a:
        raise HTTPException(404, "Alert not found")
    if u.role == "hod":
        st = db.get(models.Student, a.student_id)
        assert_department_access(u, st.branch if st else None)
    if a.acknowledged_at is None:
        a.acknowledged_at = models.now()
        a.acknowledged_by_user_id = u.id
        a.is_read = True
        if a.escalation_status == "pending":
            a.escalation_status = "acknowledged"
        db.commit()
        services.audit(db, u.username, "alert_acknowledged", f"alert={a.id} student={a.student_id}")
    ack_user = db.get(models.User, a.acknowledged_by_user_id) if a.acknowledged_by_user_id else None
    return dict(
        ok=True,
        id=a.id,
        is_read=a.is_read,
        acknowledged_at=a.acknowledged_at.isoformat() if a.acknowledged_at else None,
        acknowledged_by_user_id=a.acknowledged_by_user_id,
        acknowledged_by_name=ack_user.full_name if ack_user else None,
        escalation_status=a.escalation_status,
    )


@app.post("/api/alerts/read-all")
def read_all(db: Session = Depends(get_db), u=Depends(staff)):
    q = db.query(models.Alert)
    if u.role == "hod":
        assert_department_access(u, u.department)
        dept_sids = [s.student_id for s in db.query(models.Student).filter_by(branch=u.department).all()]
        if dept_sids:
            q.filter(models.Alert.student_id.in_(dept_sids)).update({models.Alert.is_read: True}, synchronize_session=False)
    else:
        q.update({models.Alert.is_read: True})
    db.commit()
    return dict(ok=True)


# ---------- web push notifications ----------
@app.get("/api/push/vapid-public-key")
def push_vapid_public_key(u=Depends(staff)):
    return dict(configured=push.is_configured(), public_key=push.get_public_key())


@app.get("/api/push/status")
def push_status(db: Session = Depends(get_db), u: models.User = Depends(staff)):
    active_count = (
        db.query(models.PushSubscription)
        .filter_by(user_id=u.id, is_active=True)
        .count()
    )
    return dict(
        configured=push.is_configured(),
        subscribed=active_count > 0,
        subscription_count=active_count,
    )


@app.post("/api/push/subscribe", status_code=201)
def push_subscribe(body: schemas.PushSubscriptionIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    try:
        endpoint = push.validate_endpoint(body.endpoint)
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    sub = db.query(models.PushSubscription).filter_by(endpoint=endpoint).first()
    if sub:
        sub.user_id = u.id
        sub.p256dh = body.keys.p256dh
        sub.auth = body.keys.auth
        sub.user_agent = (body.user_agent or "")[:255]
        sub.is_active = True
        sub.failure_count = 0
        sub.last_error = None
        sub.updated_at = models.now()
    else:
        sub = models.PushSubscription(
            user_id=u.id,
            endpoint=endpoint,
            p256dh=body.keys.p256dh,
            auth=body.keys.auth,
            user_agent=(body.user_agent or "")[:255],
            is_active=True,
        )
        db.add(sub)
    db.commit()
    services.audit(db, u.username, "push_subscribed", f"role={u.role}")
    return dict(ok=True, id=sub.id, subscribed=True)


@app.delete("/api/push/subscribe")
def push_unsubscribe(
    body: schemas.PushUnsubscribeIn | None = None,
    db: Session = Depends(get_db),
    u: models.User = Depends(staff),
):
    q = db.query(models.PushSubscription).filter_by(user_id=u.id, is_active=True)
    if body and body.endpoint:
        q = q.filter_by(endpoint=body.endpoint.strip())
    rows = q.all()
    for sub in rows:
        sub.is_active = False
        sub.updated_at = models.now()
    db.commit()
    services.audit(db, u.username, "push_unsubscribed", f"count={len(rows)}")
    return dict(ok=True, deactivated=len(rows), subscribed=False)


@app.post("/api/internal/escalate")
def internal_escalate(
    x_cron_secret: str | None = Header(default=None, alias="X-Cron-Secret"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
):
    expected = (os.getenv("CRON_SECRET") or "").strip()
    if not expected:
        raise HTTPException(503, "Internal escalation endpoint is not configured")
    provided = (x_cron_secret or "").strip()
    if not provided and authorization and authorization.lower().startswith("bearer "):
        provided = authorization[7:].strip()
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(401, "Invalid cron secret")
    return push.escalate_overdue_alerts(db, send_email_fn=services.send_email)


# ---------- model & admin ----------
@app.get("/api/model/metrics")
def model_metrics(u=Depends(staff)):
    return predictor.metrics()


@app.post("/api/model/retrain")
def retrain(db: Session = Depends(get_db), u=Depends(admin_only)):
    from ml import train
    train.main()
    predictor.reload()
    res = services.run_predictions(db, notify=False)
    services.audit(db, u.username, "retrain", f"recall={predictor.metrics()['holdout']['recall']:.3f}")
    return dict(metrics=predictor.metrics(), predictions=res)


@app.get("/api/users")
def users(db: Session = Depends(get_db), u=Depends(admin_only)):
    return [
        dict(
            id=x.id,
            username=x.username,
            name=x.full_name,
            role=x.role,
            student_id=x.student_id,
            department=x.department,
            phone_verified=x.phone_verified,
            is_active=x.is_active,
        )
        for x in db.query(models.User).order_by(models.User.id).all()
    ]


@app.post("/api/users", status_code=201)
def create_user(body: schemas.UserIn, db: Session = Depends(get_db), u=Depends(admin_only)):
    role = body.role.strip().lower()
    if role not in VALID_ROLES:
        raise HTTPException(400, f"Role must be one of: {', '.join(VALID_ROLES)}")
    username = body.username.strip()
    if db.query(models.User).filter_by(username=username).first():
        raise HTTPException(409, "Username already exists")
    phone = body.phone.strip() if body.phone else None
    if phone and db.query(models.User).filter_by(phone=phone).first():
        raise HTTPException(409, "Phone number already registered")

    dept = body.department.strip().upper() if body.department else None
    if role == "hod" and not dept:
        raise HTTPException(400, "HOD accounts require a valid department (e.g. CSE, ECE, IT, ME, CE)")

    if role == "student" and not (body.student_id and db.get(models.Student, body.student_id)):
        raise HTTPException(400, "Students need a valid student_id")

    unique_sids = list(dict.fromkeys([s.strip().upper() for s in (body.student_ids or []) if s and s.strip()]))
    if role == "parent" and unique_sids:
        for sid in unique_sids:
            if not db.get(models.Student, sid):
                raise HTTPException(400, f"Invalid student_id in parent link: {sid}")

    new_user = models.User(
        username=username,
        password_hash=hash_password(body.password),
        full_name=body.full_name.strip(),
        role=role,
        student_id=body.student_id if role == "student" else None,
        department=dept if role in ("hod", "teacher") else None,
        phone=phone,
        is_active=True,
    )
    db.add(new_user)
    db.flush()

    if role == "parent" and unique_sids:
        for sid in unique_sids:
            db.add(
                models.ParentStudentLink(
                    parent_user_id=new_user.id,
                    student_id=sid,
                    relationship_type=body.relationship_type,
                    verified=False,
                )
            )
            services.audit(db, u.username, "parent_link_created", f"{username}->{sid} (verified=False)")

    db.commit()
    services.audit(db, u.username, "create_user", f"{username} ({role})")
    return dict(ok=True, id=new_user.id, username=new_user.username, role=new_user.role)


@app.patch("/api/users/{username}")
def update_user(username: str, body: schemas.UserUpdateIn, db: Session = Depends(get_db), u=Depends(admin_only)):
    target = db.query(models.User).filter_by(username=username).first()
    if not target:
        raise HTTPException(404, "User not found")
    if body.role is not None:
        new_role = body.role.strip().lower()
        if new_role not in VALID_ROLES:
            raise HTTPException(400, f"Role must be one of: {', '.join(VALID_ROLES)}")
        if new_role == "hod" and not (body.department or target.department):
            raise HTTPException(400, "HOD role requires a department")
        if new_role != target.role:
            services.audit(db, u.username, "role_change", f"{username}: {target.role}->{new_role}")
            target.role = new_role
    if body.department is not None:
        target.department = body.department.strip().upper() or None
    if body.is_active is not None:
        target.is_active = body.is_active
    db.commit()
    services.audit(db, u.username, "update_user", f"{username} active={target.is_active} dept={target.department}")
    return dict(ok=True, username=target.username, role=target.role, department=target.department, is_active=target.is_active)


@app.get("/api/admin/parent-links")
def list_parent_links(db: Session = Depends(get_db), u=Depends(admin_only)):
    links = db.query(models.ParentStudentLink).order_by(models.ParentStudentLink.id.desc()).all()
    users_map = {x.id: x for x in db.query(models.User).all()}
    st_map = {s.student_id: s for s in db.query(models.Student).all()}
    return [
        dict(
            id=lk.id,
            parent_user_id=lk.parent_user_id,
            parent_username=users_map[lk.parent_user_id].username if lk.parent_user_id in users_map else "",
            parent_name=users_map[lk.parent_user_id].full_name if lk.parent_user_id in users_map else "",
            student_id=lk.student_id,
            student_name=st_map[lk.student_id].name if lk.student_id in st_map else "",
            relationship_type=lk.relationship_type,
            verified=lk.verified,
        )
        for lk in links
    ]


@app.post("/api/admin/parent-links", status_code=201)
def create_parent_link(body: schemas.ParentLinkIn, db: Session = Depends(get_db), u=Depends(admin_only)):
    parent = None
    if body.parent_user_id is not None:
        parent = db.get(models.User, body.parent_user_id)
    elif body.parent_username:
        parent = db.query(models.User).filter_by(username=body.parent_username.strip()).first()
    if not parent:
        raise HTTPException(404, "Parent user not found")
    if parent.role != "parent":
        raise HTTPException(400, "Target user must have role='parent'")

    sid = body.student_id.strip().upper()
    if not db.get(models.Student, sid):
        raise HTTPException(404, f"Student {sid} not found")

    existing = db.query(models.ParentStudentLink).filter_by(parent_user_id=parent.id, student_id=sid).first()
    if existing:
        raise HTTPException(409, f"Link already exists between {parent.username} and {sid}")

    link = models.ParentStudentLink(
        parent_user_id=parent.id,
        student_id=sid,
        relationship_type=body.relationship_type,
        verified=False,
    )
    db.add(link)
    db.commit()
    services.audit(db, u.username, "parent_link_created", f"{parent.username}->{sid} (verified=False)")
    return dict(id=link.id, parent_user_id=parent.id, student_id=sid, verified=link.verified)


@app.patch("/api/admin/parent-links/{link_id}/verify")
def verify_parent_link(link_id: int, body: schemas.ParentLinkVerifyIn, db: Session = Depends(get_db), u=Depends(admin_only)):
    link = db.get(models.ParentStudentLink, link_id)
    if not link:
        raise HTTPException(404, "Parent-student link not found")
    link.verified = body.verified
    db.commit()
    parent = db.get(models.User, link.parent_user_id)
    evt = "parent_link_verified" if body.verified else "parent_link_revoked"
    services.audit(db, u.username, evt, f"{parent.username if parent else link.parent_user_id}->{link.student_id}")
    return dict(id=link.id, student_id=link.student_id, verified=link.verified)


@app.get("/api/audit")
def audit_log(db: Session = Depends(get_db), u=Depends(admin_only)):
    return [dict(time=a.created_at.strftime("%d %b %H:%M"), user=a.username, event=a.event, detail=a.detail)
            for a in db.query(models.AuditLog).order_by(models.AuditLog.id.desc()).limit(80).all()]


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return dict(status="ok", model=predictor.load()["name"], database=get_db_backend(), db_connected=True)


# serve the built frontend if present (single-command deployment, with SPA fallback for /login, /students ...)
DIST = (Path(__file__).resolve().parent.parent.parent / "frontend" / "dist").resolve()
if DIST.exists():
    from fastapi.responses import FileResponse

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        f = (DIST / path).resolve()
        if path and f.is_file() and DIST in f.parents:
            return FileResponse(f)
        return FileResponse(DIST / "index.html")
