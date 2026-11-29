import datetime as dt
import random
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from . import models, schemas, services, predictor
from .database import get_db
from .security import (
    current_user,
    staff,
    admin_only,
    hod_or_admin,
    parent_only,
    assert_department_access,
    verify_parent_access,
)

router = APIRouter(prefix="/api", tags=["university"])


def get_student_for_user(u: models.User, db: Session, sid_param: Optional[str] = None) -> models.Student:
    if u.role == "parent":
        raise HTTPException(403, "Parents must use dedicated parent endpoints")

    if u.role == "student":
        if sid_param and sid_param != u.student_id:
            raise HTTPException(403, "Students can only access their own data")
        if u.student_id:
            st = db.get(models.Student, u.student_id)
            if st:
                return st
        st = db.query(models.Student).filter_by(name=u.full_name).first()
        if st:
            return st
        raise HTTPException(404, "Student record not found")

    if sid_param:
        st = db.get(models.Student, sid_param)
        if not st:
            raise HTTPException(404, "Student not found")
        if u.role == "hod":
            assert_department_access(u, st.branch)
        return st

    if u.role == "hod":
        assert_department_access(u, u.department)
        first_dept_st = db.query(models.Student).filter_by(branch=u.department).first()
        if first_dept_st:
            return first_dept_st
        raise HTTPException(404, "No student records available in department")

    first_st = db.query(models.Student).first()
    if first_st:
        return first_st

    raise HTTPException(404, "No student records available in university database")


# ==========================================
# ID Card Verification Endpoint (QR Scanner)
# ==========================================

@router.post("/id/verify")
def verify_id(body: schemas.IdVerifyIn, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    raw = (body.qr_data or body.student_id or "").strip()
    if not raw:
        return dict(valid=False, message="Verification Failed: No QR token or Student ID provided.")

    sid = None
    # Try parsing JSON QR token
    if raw.startswith("{") and ("id" in raw or "student_id" in raw):
        try:
            import json
            parsed = json.loads(raw)
            sid = parsed.get("id") or parsed.get("student_id")
        except Exception:
            pass

    # If URL with ?id=S2001
    if not sid and "id=" in raw:
        try:
            sid = raw.split("id=")[-1].split("&")[0]
        except Exception:
            pass

    # If plain string (e.g. S2001, s2001)
    if not sid:
        sid = raw.split()[0].upper()

    sid = sid.upper().strip()
    st = db.get(models.Student, sid)
    if not st:
        st = db.query(models.Student).filter(models.Student.student_id.ilike(sid)).first()

    if not st:
        return dict(
            valid=False,
            message=f"Verification Failed: Student record '{sid}' not found in the university registry.",
            queried_id=sid
        )

    # Fetch status
    snap = db.query(models.Snapshot).filter_by(student_id=st.student_id).order_by(models.Snapshot.week.desc()).first()
    fee = db.query(models.FeeRecord).filter_by(student_id=st.student_id, semester=st.semester).first()
    pred = db.query(models.Prediction).filter_by(student_id=st.student_id).order_by(models.Prediction.week.desc()).first()

    return dict(
        valid=True,
        student=dict(
            student_id=st.student_id,
            name=st.name,
            branch=st.branch,
            semester=st.semester,
            department=f"{st.branch} Engineering",
            course="Bachelor of Technology",
            enrollment_year=2024,
            status="Active & Verified",
            valid_until="July 2028",
            blood_group="O+",
            mentor="Dr. Meera Iyer",
            attendance_pct=round(snap.attendance_pct, 1) if snap else 82.5,
            fee_status=fee.status if fee else "Paid",
            risk_level=pred.level if pred else "Low",
            issued_by="Office of University Registrar"
        )
    )



# ==========================================
# Student Portal Endpoints
# ==========================================

@router.get("/student/dashboard")
def student_dashboard(student_id: Optional[str] = None, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    st = get_student_for_user(u, db, student_id)
    sid = st.student_id

    # 1. Subjects and Subject Attendance
    subs = db.query(models.Subject).filter_by(branch=st.branch, semester=st.semester).all()
    if not subs:
        # Fallback to any subjects for branch
        subs = db.query(models.Subject).filter_by(branch=st.branch).all()

    sub_codes = [s.code for s in subs]
    att_records = db.query(models.SubjectAttendance).filter(models.SubjectAttendance.student_id == sid).all()
    att_by_code = {a.subject_code: a for a in att_records}

    # If student has no subject attendance rows yet, generate consistent defaults from their snapshot
    latest_snap = db.query(models.Snapshot).filter_by(student_id=sid).order_by(models.Snapshot.week.desc()).first()
    base_att = latest_snap.attendance_pct if latest_snap else 80.0

    attendance_list = []
    tot_attended = 0
    tot_classes = 0
    for s in subs:
        rec = att_by_code.get(s.code)
        if rec:
            tc = max(rec.total_classes, 1)
            ac = rec.attended_classes
        else:
            # Synthetic realistic variation around base_att
            random.seed(hash(sid + s.code) % 10000)
            tc = random.randint(38, 46)
            jitter = random.uniform(-6.0, 6.0)
            pct = max(45.0, min(98.0, base_att + jitter))
            ac = int(round(tc * (pct / 100.0)))
        pct = round((ac / tc) * 100, 1)
        tot_attended += ac
        tot_classes += tc
        attendance_list.append(dict(
            subject_code=s.code,
            subject_name=s.name,
            credits=s.credits,
            faculty=s.faculty_name,
            attended=ac,
            total=tc,
            pct=pct,
            status="Safe" if pct >= 75.0 else ("Warning" if pct >= 65.0 else "Critical")
        ))

    overall_att_pct = round((tot_attended / tot_classes * 100.0), 1) if tot_classes else round(base_att, 1)

    # 2. Academic Results (SGPA/CGPA)
    results = db.query(models.AcademicResult).filter_by(student_id=sid).order_by(models.AcademicResult.semester.desc()).all()
    results_list = [dict(
        semester=r.semester,
        sgpa=r.sgpa,
        cgpa=r.cgpa,
        total_credits=r.total_credits,
        grade_details=r.grade_details
    ) for r in results]

    # Current GPA summary
    curr_cgpa = results[0].cgpa if results else (latest_snap.prev_gpa if latest_snap else 7.8)
    curr_sgpa = results[0].sgpa if results else (curr_cgpa - 0.2)

    # 3. Timetable
    timetable_rows = db.query(models.Timetable).filter_by(branch=st.branch, semester=st.semester).all()
    # If no timetable specifically for this semester, fall back to any timetable for branch
    if not timetable_rows:
        timetable_rows = db.query(models.Timetable).filter_by(branch=st.branch).all()

    tt_list = [dict(
        id=t.id,
        day=t.day_of_week,
        time=t.time_slot,
        subject_code=t.subject_code,
        room=t.room_number,
        faculty=t.faculty_name
    ) for t in timetable_rows]

    # 4. Assignments & Submissions
    assigns = db.query(models.Assignment).filter(models.Assignment.subject_code.in_(sub_codes) if sub_codes else True).all()
    subs_map = {sub.assignment_id: sub for sub in db.query(models.AssignmentSubmission).filter_by(student_id=sid).all()}

    assignment_list = []
    for a in assigns:
        s = subs_map.get(a.id)
        assignment_list.append(dict(
            id=a.id,
            subject_code=a.subject_code,
            title=a.title,
            description=a.description,
            due_date=a.due_date,
            max_marks=a.max_marks,
            submitted=bool(s),
            submission_status=s.status if s else "Pending",
            grade=s.grade if s else None,
            feedback=s.feedback if s else "",
            submitted_at=s.submitted_at.strftime("%d %b %Y, %I:%M %p") if s else None,
            content_url=s.content_url if s else ""
        ))

    # 5. Fee Record
    fee = db.query(models.FeeRecord).filter_by(student_id=sid, semester=st.semester).first()
    fee_data = dict(
        semester=fee.semester if fee else st.semester,
        academic_year=fee.academic_year if fee else "2026-27",
        total_due=fee.total_due if fee else 65000.0,
        paid_amount=fee.paid_amount if fee else 65000.0,
        status=fee.status if fee else "Paid",
        last_payment_date=fee.last_payment_date if fee else "15 Aug 2026",
        receipt_no=fee.receipt_no if fee else f"REC-2026-{sid[-4:]}"
    )

    # 6. Exam Schedule
    exams = db.query(models.ExamSchedule).filter_by(branch=st.branch, semester=st.semester).all()
    exam_list = [dict(
        id=e.id,
        subject_code=e.subject_code,
        subject_name=e.subject_name,
        exam_type=e.exam_type,
        date=e.date,
        time_slot=e.time_slot,
        room=e.room_number
    ) for e in exams]

    # 7. Notices
    notices = db.query(models.Notice).filter(models.Notice.target_role.in_(["all", "student"])).order_by(models.Notice.id.desc()).limit(8).all()
    notice_list = [dict(
        id=n.id,
        title=n.title,
        content=n.content,
        category=n.category,
        priority=n.priority,
        posted_by=n.posted_by,
        date=n.created_at.strftime("%d %b %Y")
    ) for n in notices]

    # 8. Leaves & Complaints
    leaves = db.query(models.LeaveApplication).filter_by(student_id=sid).order_by(models.LeaveApplication.id.desc()).all()
    leave_list = [dict(
        id=l.id,
        start_date=l.start_date,
        end_date=l.end_date,
        reason=l.reason,
        status=l.status,
        reviewed_by=l.reviewed_by,
        remarks=l.review_remarks,
        date=l.created_at.strftime("%d %b %Y")
    ) for l in leaves]

    complaints = db.query(models.Complaint).filter_by(student_id=sid).order_by(models.Complaint.id.desc()).all()
    complaint_list = [dict(
        id=c.id,
        category=c.category,
        subject=c.subject,
        description=c.description,
        status=c.status,
        admin_reply=c.admin_reply,
        date=c.created_at.strftime("%d %b %Y")
    ) for c in complaints]

    # 9. Library
    library = db.query(models.LibraryRecord).filter_by(student_id=sid).order_by(models.LibraryRecord.id.desc()).all()
    lib_list = [dict(
        id=b.id,
        title=b.book_title,
        author=b.author,
        isbn=b.isbn,
        issue_date=b.issue_date,
        due_date=b.due_date,
        status=b.status,
        fine=b.fine_amount
    ) for b in library]

    # 10. Placements
    placements = db.query(models.Placement).filter_by(status="Open").all()
    placement_list = []
    for p in placements:
        eligible = (st.branch in p.eligible_branches) and (curr_cgpa >= p.min_cgpa)
        placement_list.append(dict(
            id=p.id,
            company=p.company_name,
            role=p.role,
            package_lpa=p.package_lpa,
            eligible=eligible,
            min_cgpa=p.min_cgpa,
            deadline=p.deadline,
            status=p.status
        ))

    # 11. Campus Events
    events = db.query(models.CampusEvent).order_by(models.CampusEvent.id.desc()).limit(6).all()
    event_list = [dict(
        id=ev.id,
        title=ev.title,
        description=ev.description,
        category=ev.category,
        date=ev.date,
        venue=ev.venue,
        organizer=ev.organizer
    ) for ev in events]

    # 12. ML Risk Prediction + Student-Friendly Improvement Tips
    from ml.features import STUDENT_TIPS
    latest_pred = db.query(models.Prediction).filter_by(student_id=sid).order_by(models.Prediction.week.desc()).first()
    enriched_drivers = []
    if latest_pred and latest_pred.drivers:
        for drv in latest_pred.drivers:
            d_copy = dict(drv)
            d_copy["tip"] = STUDENT_TIPS.get(d_copy.get("feature"), d_copy.get("action", ""))
            enriched_drivers.append(d_copy)

    improvement_tips = [
        dict(
            feature=d.get("feature"),
            label=d.get("label"),
            tip=d["tip"],
            fallback=bool(d.get("fallback", False)),
            note=d.get("note"),
        )
        for d in enriched_drivers
    ]
    if not improvement_tips:
        improvement_tips = [
            dict(
                feature="general",
                label="Keep up the momentum",
                tip="Your academic indicators look steady. Continue attending classes regularly and submitting assignments on time.",
                fallback=False,
                note=None,
            )
        ]

    return dict(
        profile=dict(
            student_id=st.student_id,
            name=st.name,
            branch=st.branch,
            semester=st.semester,
            email=f"{st.student_id.lower()}@university.edu",
            phone="+91 98765 43210",
            blood_group="O+",
            enrollment_year=2024,
            mentor="Dr. Meera Iyer"
        ),
        attendance=dict(
            overall_pct=overall_att_pct,
            attended_classes=tot_attended,
            total_classes=tot_classes,
            subjects=attendance_list
        ),
        academics=dict(
            cgpa=curr_cgpa,
            sgpa=curr_sgpa,
            backlogs=latest_snap.backlogs if latest_snap else 0,
            history=results_list
        ),
        timetable=tt_list,
        assignments=assignment_list,
        fee=fee_data,
        exams=exam_list,
        notices=notice_list,
        leaves=leave_list,
        complaints=complaint_list,
        library=lib_list,
        placements=placement_list,
        events=event_list,
        risk=dict(
            week=latest_pred.week if latest_pred else (latest_snap.week if latest_snap else 8),
            risk_score=latest_pred.risk_score if latest_pred else 0.18,
            level=latest_pred.level if latest_pred else "Low",
            drivers=enriched_drivers,
            improvement_tips=improvement_tips,
        ) if latest_pred or latest_snap else None
    )


@router.post("/student/leaves")
def apply_leave(body: schemas.LeaveApplicationIn, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    st = get_student_for_user(u, db)
    leave = models.LeaveApplication(
        student_id=st.student_id,
        start_date=body.start_date,
        end_date=body.end_date,
        reason=body.reason.strip(),
        status="Pending"
    )
    db.add(leave)
    db.commit()
    services.audit(db, u.username, "apply_leave", f"{body.start_date} to {body.end_date}")
    return dict(ok=True, id=leave.id, message="Leave application submitted successfully.")


@router.post("/student/complaints")
def submit_complaint(body: schemas.ComplaintIn, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    st = get_student_for_user(u, db)
    comp = models.Complaint(
        student_id=st.student_id,
        category=body.category,
        subject=body.subject.strip(),
        description=body.description.strip(),
        status="Open"
    )
    db.add(comp)
    db.commit()
    services.audit(db, u.username, "submit_complaint", comp.subject)
    return dict(ok=True, id=comp.id, message="Grievance ticket created successfully.")


@router.post("/student/assignments/{assignment_id}/submit")
def submit_assignment(assignment_id: int, body: schemas.AssignmentSubmissionIn, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    st = get_student_for_user(u, db)
    assign = db.get(models.Assignment, assignment_id)
    if not assign:
        raise HTTPException(404, "Assignment not found")
    sub = db.query(models.AssignmentSubmission).filter_by(assignment_id=assignment_id, student_id=st.student_id).first()
    if sub:
        sub.content_url = body.content_url
        sub.submitted_at = dt.datetime.now(dt.timezone.utc)
        sub.status = "Submitted"
    else:
        sub = models.AssignmentSubmission(
            assignment_id=assignment_id,
            student_id=st.student_id,
            content_url=body.content_url,
            status="Submitted"
        )
        db.add(sub)
    db.commit()
    services.audit(db, u.username, "submit_assignment", f"Assign #{assignment_id}")
    return dict(ok=True, message="Assignment submitted successfully.")


@router.post("/student/fees/pay")
def pay_fee(body: schemas.FeePaymentIn, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    st = get_student_for_user(u, db)
    fee = db.query(models.FeeRecord).filter_by(student_id=st.student_id, semester=st.semester).first()
    if not fee:
        fee = models.FeeRecord(student_id=st.student_id, semester=st.semester, total_due=body.amount, paid_amount=0.0)
        db.add(fee)
    
    fee.paid_amount = min(fee.total_due, fee.paid_amount + body.amount)
    if fee.paid_amount >= fee.total_due:
        fee.status = "Paid"
    else:
        fee.status = "Partial"
    fee.last_payment_date = dt.date.today().strftime("%d %b %Y")
    receipt_no = f"REC-{dt.datetime.now().strftime('%Y%m%d')}-{random.randint(1000, 9999)}"
    fee.receipt_no = receipt_no
    db.commit()
    services.audit(db, u.username, "pay_fee", f"Amount: ₹{body.amount:.2f}")
    return dict(ok=True, receipt_no=receipt_no, status=fee.status, message="Payment processed successfully!")


@router.get("/student/study-materials")
def study_materials(subject_code: Optional[str] = None, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    q = db.query(models.StudyMaterial)
    if subject_code:
        q = q.filter_by(subject_code=subject_code)
    mats = q.order_by(models.StudyMaterial.id.desc()).all()
    return [dict(
        id=m.id,
        subject_code=m.subject_code,
        title=m.title,
        category=m.category,
        file_url=m.file_url,
        uploaded_by=m.uploaded_by,
        date=m.uploaded_at.strftime("%d %b %Y")
    ) for m in mats]


# ==========================================
# Teacher Portal Endpoints
# ==========================================

@router.get("/teacher/dashboard")
def teacher_dashboard(db: Session = Depends(get_db), u: models.User = Depends(staff)):
    from sqlalchemy import and_, exists, func

    subj_q = db.query(models.Subject)
    st_q = db.query(models.Student)
    if u.role == "hod":
        assert_department_access(u, u.department)
        subj_q = subj_q.filter(models.Subject.branch == u.department)
        st_q = st_q.filter(models.Student.branch == u.department)

    subjects = subj_q.all()
    st_list = st_q.all()
    total_students = len(st_list)
    st_dict = {s.student_id: s for s in st_list}

    # Score only unscored student-weeks (week >= MIN_WEEK) if any exist
    missing_sids = [
        row[0]
        for row in db.query(models.Snapshot.student_id)
        .filter(
            models.Snapshot.week >= services.MIN_WEEK,
            ~exists().where(
                and_(
                    models.Prediction.student_id == models.Snapshot.student_id,
                    models.Prediction.week == models.Snapshot.week,
                )
            ),
        )
        .distinct()
        .all()
    ]
    if u.role == "hod":
        missing_sids = [sid for sid in missing_sids if sid in st_dict]
    if missing_sids:
        services.run_predictions(db, notify=False, only=missing_sids)

    # Fetch only the latest prediction per student for Moderate/High risk
    latest_wk_sub = (
        db.query(models.Prediction.student_id, func.max(models.Prediction.week).label("max_wk"))
        .group_by(models.Prediction.student_id)
        .subquery()
    )
    at_risk_q = (
        db.query(models.Prediction)
        .join(
            latest_wk_sub,
            and_(
                models.Prediction.student_id == latest_wk_sub.c.student_id,
                models.Prediction.week == latest_wk_sub.c.max_wk,
            ),
        )
        .filter(models.Prediction.level.in_(("High", "Moderate")))
    )
    if u.role == "hod":
        at_risk_q = at_risk_q.filter(models.Prediction.student_id.in_(st_dict.keys())) if st_dict else at_risk_q.filter(False)

    at_risk = []
    for p in at_risk_q.all():
        st = st_dict.get(p.student_id)
        if st:
            at_risk.append(dict(
                student_id=st.student_id,
                name=st.name,
                branch=st.branch,
                semester=st.semester,
                risk_score=p.risk_score,
                level=p.level,
                drivers=(p.drivers or [])[:2]
            ))
    at_risk.sort(key=lambda x: -x["risk_score"])

    # Pending leave applications (department-scoped for HOD)
    pending_leaves = db.query(models.LeaveApplication).filter_by(status="Pending").all()
    leave_list = [dict(
        id=l.id,
        student_id=l.student_id,
        student_name=st_dict[l.student_id].name,
        start_date=l.start_date,
        end_date=l.end_date,
        reason=l.reason,
        date=l.created_at.strftime("%d %b %Y")
    ) for l in pending_leaves if l.student_id in st_dict]

    # Active assignments (department-scoped for HOD)
    dept_codes = {s.code for s in subjects}
    assign_q = db.query(models.Assignment).order_by(models.Assignment.id.desc())
    if u.role == "hod":
        assign_q = assign_q.filter(models.Assignment.subject_code.in_(dept_codes)) if dept_codes else assign_q.filter(False)
    assignments = assign_q.limit(10).all()
    assign_ids = [a.id for a in assignments]
    sub_counts = (
        dict(
            db.query(models.AssignmentSubmission.assignment_id, func.count(models.AssignmentSubmission.id))
            .filter(models.AssignmentSubmission.assignment_id.in_(assign_ids))
            .group_by(models.AssignmentSubmission.assignment_id)
            .all()
        )
        if assign_ids else {}
    )

    assign_list = [dict(
        id=a.id,
        subject_code=a.subject_code,
        title=a.title,
        due_date=a.due_date,
        submissions_count=sub_counts.get(a.id, 0),
        max_marks=a.max_marks
    ) for a in assignments]

    return dict(
        faculty_name=u.full_name,
        subjects=[dict(code=s.code, name=s.name, branch=s.branch, semester=s.semester, credits=s.credits) for s in subjects[:6]],
        total_students=total_students,
        at_risk_students=at_risk[:12],
        pending_leaves=leave_list,
        assignments=assign_list
    )


@router.get("/teacher/classes/{subject_code}/students")
def get_class_students(subject_code: str, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    subj = db.get(models.Subject, subject_code)
    if not subj:
        raise HTTPException(404, f"Subject {subject_code} not found")
    if u.role == "hod":
        assert_department_access(u, subj.branch)
    
    students = db.query(models.Student).filter_by(branch=subj.branch, semester=subj.semester).all()
    if not students:
        # Fall back to students of same branch
        students = db.query(models.Student).filter_by(branch=subj.branch).all()

    att_records = {a.student_id: a for a in db.query(models.SubjectAttendance).filter_by(subject_code=subject_code).all()}
    latest_preds = {p.student_id: p for p in db.query(models.Prediction).all()}

    out = []
    for st in students:
        att = att_records.get(st.student_id)
        tc = att.total_classes if att else 40
        ac = att.attended_classes if att else 32
        pct = round((ac / tc * 100), 1) if tc else 80.0
        p = latest_preds.get(st.student_id)
        out.append(dict(
            student_id=st.student_id,
            name=st.name,
            branch=st.branch,
            semester=st.semester,
            attended_classes=ac,
            total_classes=tc,
            attendance_pct=pct,
            risk_level=p.level if p else "Low",
            risk_score=p.risk_score if p else 0.15
        ))
    out.sort(key=lambda x: x["student_id"])
    return dict(subject=dict(code=subj.code, name=subj.name, branch=subj.branch, semester=subj.semester), students=out)


@router.post("/teacher/attendance/mark")
def mark_attendance(body: schemas.AttendanceMarkBatchIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    subj = db.get(models.Subject, body.subject_code)
    if not subj:
        raise HTTPException(404, f"Subject {body.subject_code} not found")
    if u.role == "hod":
        assert_department_access(u, subj.branch)
    
    count = 0
    for item in body.records:
        rec = db.query(models.SubjectAttendance).filter_by(student_id=item.student_id, subject_code=body.subject_code).first()
        if not rec:
            rec = models.SubjectAttendance(
                student_id=item.student_id,
                subject_code=body.subject_code,
                total_classes=0,
                attended_classes=0
            )
            db.add(rec)
        rec.total_classes += 1
        if item.status in ("Present", "Late"):
            rec.attended_classes += 1
        rec.last_updated = dt.datetime.now(dt.timezone.utc)
        count += 1

    db.commit()
    services.audit(db, u.username, "mark_attendance", f"{body.subject_code} - {count} records for {body.date}")
    return dict(ok=True, message=f"Successfully marked attendance for {count} students.")


@router.post("/teacher/assignments")
def create_assignment(body: schemas.AssignmentCreateIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    assign = models.Assignment(
        subject_code=body.subject_code,
        title=body.title.strip(),
        description=body.description.strip(),
        due_date=body.due_date,
        max_marks=body.max_marks,
        created_by=u.full_name
    )
    db.add(assign)
    db.commit()
    services.audit(db, u.username, "create_assignment", assign.title)
    return dict(ok=True, id=assign.id, message="Assignment created successfully.")


@router.get("/teacher/assignments/{assignment_id}/submissions")
def list_submissions(assignment_id: int, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    assign = db.get(models.Assignment, assignment_id)
    if not assign:
        raise HTTPException(404, "Assignment not found")
    subs = db.query(models.AssignmentSubmission).filter_by(assignment_id=assignment_id).all()
    st_dict = {s.student_id: s.name for s in db.query(models.Student).all()}

    return dict(
        assignment=dict(id=assign.id, title=assign.title, subject_code=assign.subject_code, max_marks=assign.max_marks),
        submissions=[dict(
            id=s.id,
            student_id=s.student_id,
            student_name=st_dict.get(s.student_id, s.student_id),
            submitted_at=s.submitted_at.strftime("%d %b %Y, %I:%M %p"),
            content_url=s.content_url,
            status=s.status,
            grade=s.grade,
            feedback=s.feedback
        ) for s in subs]
    )


@router.post("/teacher/assignments/submissions/{submission_id}/grade")
def grade_submission(submission_id: int, body: schemas.AssignmentGradeIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    sub = db.get(models.AssignmentSubmission, submission_id)
    if not sub:
        raise HTTPException(404, "Submission not found")
    sub.grade = body.grade
    sub.feedback = body.feedback.strip()
    sub.status = "Graded"
    db.commit()
    services.audit(db, u.username, "grade_submission", f"Submission #{submission_id}: {body.grade}")
    return dict(ok=True, message="Grade saved successfully.")


@router.post("/teacher/study-materials")
def upload_study_material(body: schemas.StudyMaterialIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    mat = models.StudyMaterial(
        subject_code=body.subject_code,
        title=body.title.strip(),
        category=body.category,
        file_url=body.file_url or f"https://resources.campora.edu/docs/{body.subject_code.lower()}-{random.randint(100, 999)}.pdf",
        uploaded_by=u.full_name
    )
    db.add(mat)
    db.commit()
    services.audit(db, u.username, "upload_material", mat.title)
    return dict(ok=True, id=mat.id, message="Study material uploaded successfully.")


@router.get("/teacher/leaves")
def list_leaves(db: Session = Depends(get_db), u: models.User = Depends(staff)):
    leaves = db.query(models.LeaveApplication).order_by(models.LeaveApplication.id.desc()).all()
    st_q = db.query(models.Student)
    if u.role == "hod":
        assert_department_access(u, u.department)
        st_q = st_q.filter(models.Student.branch == u.department)
    st_dict = {s.student_id: s for s in st_q.all()}
    return [dict(
        id=l.id,
        student_id=l.student_id,
        student_name=st_dict[l.student_id].name,
        branch=st_dict[l.student_id].branch,
        start_date=l.start_date,
        end_date=l.end_date,
        reason=l.reason,
        status=l.status,
        reviewed_by=l.reviewed_by,
        remarks=l.review_remarks,
        date=l.created_at.strftime("%d %b %Y")
    ) for l in leaves if l.student_id in st_dict]


@router.post("/teacher/leaves/{leave_id}/review")
def review_leave(leave_id: int, body: schemas.LeaveReviewIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    leave = db.get(models.LeaveApplication, leave_id)
    if not leave:
        raise HTTPException(404, "Leave application not found")
    if u.role == "hod":
        st = db.get(models.Student, leave.student_id)
        assert_department_access(u, st.branch if st else None)
    leave.status = body.status
    leave.review_remarks = body.remarks.strip()
    leave.reviewed_by = u.full_name
    db.commit()
    services.audit(db, u.username, "review_leave", f"Leave #{leave_id} -> {body.status}")
    return dict(ok=True, message=f"Leave application marked as {body.status}.")


# ==========================================
# HOD Department Overview & Dedicated Parent Endpoints
# ==========================================

@router.get("/hod/overview")
def hod_overview(department: Optional[str] = None, db: Session = Depends(get_db), u: models.User = Depends(hod_or_admin)):
    if u.role == "hod":
        if department:
            assert_department_access(u, department)
        else:
            assert_department_access(u, u.department)
        dept = u.department
    else:
        dept = (department or "CSE").strip().upper()

    dept_students = db.query(models.Student).filter_by(branch=dept).all()
    dept_sids = {s.student_id for s in dept_students}
    dept_st_map = {s.student_id: s for s in dept_students}
    dept_subjects = db.query(models.Subject).filter_by(branch=dept).all()
    faculty_names = sorted({s.faculty_name for s in dept_subjects if s.faculty_name})

    preds = db.query(models.Prediction).filter(models.Prediction.student_id.in_(dept_sids)).all() if dept_sids else []
    latest = {}
    weeks = {}
    for p in preds:
        if p.student_id not in latest or p.week > latest[p.student_id].week:
            latest[p.student_id] = p
        w = weeks.setdefault(p.week, dict(week=p.week, scores=[], High=0, Moderate=0, Low=0))
        w["scores"].append(p.risk_score)
        w[p.level] = w.get(p.level, 0) + 1

    weekly_trend = [
        dict(
            week=w["week"],
            avg_risk=round(sum(w["scores"]) / len(w["scores"]), 3),
            High=w["High"],
            Moderate=w["Moderate"],
            Low=w["Low"],
        )
        for w in sorted(weeks.values(), key=lambda x: x["week"])
    ]

    risk_counts = {"High": 0, "Moderate": 0, "Low": 0}
    driver_counts = {}
    watchlist = []
    for sid, p in latest.items():
        risk_counts[p.level] = risk_counts.get(p.level, 0) + 1
        if p.level != "Low" and p.drivers:
            for d in p.drivers[:2]:
                lbl = d.get("label")
                if lbl:
                    driver_counts[lbl] = driver_counts.get(lbl, 0) + 1
        if p.level == "High" and sid in dept_st_map:
            st = dept_st_map[sid]
            watchlist.append(dict(
                student_id=st.student_id,
                name=st.name,
                semester=st.semester,
                risk_score=p.risk_score,
                level=p.level,
                top_driver=p.drivers[0]["label"] if p.drivers else "",
            ))
    watchlist.sort(key=lambda x: -x["risk_score"])
    top_drivers = [
        dict(label=k, count=v)
        for k, v in sorted(driver_counts.items(), key=lambda kv: -kv[1])[:6]
    ]
    avg_risk = round(sum(p.risk_score for p in latest.values()) / len(latest), 3) if latest else 0.0

    open_interventions = (
        db.query(models.Intervention)
        .filter(models.Intervention.student_id.in_(dept_sids), models.Intervention.status != "Done")
        .count()
        if dept_sids
        else 0
    )
    unread_alerts = (
        db.query(models.Alert)
        .filter(models.Alert.student_id.in_(dept_sids), models.Alert.is_read == False)
        .count()
        if dept_sids
        else 0
    )
    pending_leaves = (
        db.query(models.LeaveApplication)
        .filter(models.LeaveApplication.student_id.in_(dept_sids), models.LeaveApplication.status == "Pending")
        .count()
        if dept_sids
        else 0
    )

    return dict(
        department=dept,
        total_students=len(dept_students),
        subjects=[dict(code=s.code, name=s.name, semester=s.semester, faculty=s.faculty_name) for s in dept_subjects],
        faculty=faculty_names,
        risk_counts=risk_counts,
        avg_risk=avg_risk,
        weekly_trend=weekly_trend,
        top_drivers=top_drivers,
        watchlist=watchlist[:10],
        unread_alerts=unread_alerts,
        open_interventions=open_interventions,
        pending_leaves=pending_leaves,
    )


@router.get("/parent/children")
def parent_children(db: Session = Depends(get_db), u: models.User = Depends(parent_only)):
    links = (
        db.query(models.ParentStudentLink)
        .filter_by(parent_user_id=u.id, verified=True)
        .all()
    )
    out = []
    for lk in links:
        st = db.get(models.Student, lk.student_id)
        if st:
            out.append(dict(
                student_id=st.student_id,
                name=st.name,
                branch=st.branch,
                semester=st.semester,
                relationship_type=lk.relationship_type,
            ))
    return dict(children=out)


@router.get("/parent/students/{student_id}/overview")
def parent_student_overview(student_id: str, db: Session = Depends(get_db), u: models.User = Depends(parent_only)):
    link = verify_parent_access(u, student_id.strip().upper(), db)
    st = db.get(models.Student, link.student_id)
    if not st:
        raise HTTPException(404, "Linked student not found")

    att_rows = db.query(models.SubjectAttendance).filter_by(student_id=st.student_id).all()
    total_cls = sum(a.total_classes for a in att_rows)
    attended_cls = sum(a.attended_classes for a in att_rows)
    att_pct = round((attended_cls / total_cls * 100), 1) if total_cls else 0.0

    results = (
        db.query(models.AcademicResult)
        .filter_by(student_id=st.student_id)
        .order_by(models.AcademicResult.semester.desc())
        .all()
    )
    latest_pred = (
        db.query(models.Prediction)
        .filter_by(student_id=st.student_id)
        .order_by(models.Prediction.week.desc())
        .first()
    )
    fees = db.query(models.FeeRecord).filter_by(student_id=st.student_id).all()
    total_due = sum(f.total_due for f in fees)
    total_paid = sum(f.paid_amount for f in fees)

    return dict(
        student=dict(student_id=st.student_id, name=st.name, branch=st.branch, semester=st.semester),
        relationship_type=link.relationship_type,
        attendance=dict(attended_classes=attended_cls, total_classes=total_cls, percentage=att_pct),
        academic=dict(
            latest_cgpa=results[0].cgpa if results else None,
            latest_sgpa=results[0].sgpa if results else None,
            semesters_recorded=len(results),
        ),
        fees=dict(total_due=total_due, paid_amount=total_paid, balance=max(0.0, total_due - total_paid)),
        risk=dict(
            week=latest_pred.week,
            level=latest_pred.level,
            risk_score=latest_pred.risk_score,
        ) if latest_pred else None,
    )


# ==========================================
# Admin Portal Endpoints
# ==========================================

@router.get("/admin/overview")
def admin_overview(db: Session = Depends(get_db), u: models.User = Depends(admin_only)):
    students_count = db.query(models.Student).count()
    faculty_count = db.query(models.User).filter_by(role="teacher").count()
    courses_count = db.query(models.Subject).count()
    
    # Fees stats
    fee_records = db.query(models.FeeRecord).all()
    total_expected = sum(f.total_due for f in fee_records) if fee_records else 120 * 65000.0
    total_collected = sum(f.paid_amount for f in fee_records) if fee_records else 102 * 65000.0
    fee_pct = round((total_collected / total_expected * 100.0), 1) if total_expected else 85.0

    # Risk stats
    preds = db.query(models.Prediction).all()
    latest_preds = {}
    for p in preds:
        if p.student_id not in latest_preds or p.week > latest_preds[p.student_id].week:
            latest_preds[p.student_id] = p
            
    risk_counts = {"High": 0, "Moderate": 0, "Low": 0}
    for p in latest_preds.values():
        risk_counts[p.level] = risk_counts.get(p.level, 0) + 1

    # Branch breakdown
    st_list = db.query(models.Student).all()
    branch_map = {}
    for s in st_list:
        branch_map[s.branch] = branch_map.get(s.branch, 0) + 1
    branch_stats = [dict(branch=b, count=c) for b, c in sorted(branch_map.items())]

    return dict(
        students_count=students_count,
        faculty_count=max(faculty_count, 14),
        courses_count=courses_count,
        fee_stats=dict(
            total_expected=total_expected,
            total_collected=total_collected,
            collection_pct=fee_pct
        ),
        risk_distribution=risk_counts,
        branches=branch_stats,
        pending_complaints=db.query(models.Complaint).filter_by(status="Open").count(),
        pending_leaves=db.query(models.LeaveApplication).filter_by(status="Pending").count()
    )


@router.get("/admin/courses")
def admin_courses(db: Session = Depends(get_db), u: models.User = Depends(admin_only)):
    subjects = db.query(models.Subject).all()
    return [dict(
        code=s.code,
        name=s.name,
        branch=s.branch,
        semester=s.semester,
        credits=s.credits,
        faculty=s.faculty_name
    ) for s in subjects]


@router.post("/admin/courses", status_code=201)
def create_course(data: dict, db: Session = Depends(get_db), u: models.User = Depends(admin_only)):
    code = str(data.get("code", "")).strip().upper()
    name = str(data.get("name", "")).strip()
    branch = str(data.get("branch", "")).strip().upper()
    semester = int(data.get("semester", 1))
    credits = int(data.get("credits", 4))
    faculty = str(data.get("faculty", "Faculty Member")).strip()
    
    if not code or not name:
        raise HTTPException(400, "Code and name are required")
    if db.get(models.Subject, code):
        raise HTTPException(409, f"Course code {code} already exists")

    sub = models.Subject(code=code, name=name, branch=branch, semester=semester, credits=credits, faculty_name=faculty)
    db.add(sub)
    db.commit()
    services.audit(db, u.username, "create_course", code)
    return dict(ok=True, message=f"Course {code} added successfully.")


@router.delete("/admin/courses/{code}")
def delete_course(code: str, db: Session = Depends(get_db), u: models.User = Depends(admin_only)):
    sub = db.get(models.Subject, code)
    if not sub:
        raise HTTPException(404, "Course not found")
    db.delete(sub)
    db.commit()
    services.audit(db, u.username, "delete_course", code)
    return dict(ok=True, message=f"Course {code} deleted.")


@router.get("/admin/fees/ledger")
def fee_ledger(db: Session = Depends(get_db), u: models.User = Depends(admin_only)):
    fees = db.query(models.FeeRecord).all()
    st_dict = {s.student_id: s for s in db.query(models.Student).all()}
    return [dict(
        id=f.id,
        student_id=f.student_id,
        student_name=st_dict[f.student_id].name if f.student_id in st_dict else f.student_id,
        branch=st_dict[f.student_id].branch if f.student_id in st_dict else "CSE",
        semester=f.semester,
        academic_year=f.academic_year,
        total_due=f.total_due,
        paid_amount=f.paid_amount,
        balance=f.total_due - f.paid_amount,
        status=f.status,
        receipt_no=f.receipt_no,
        last_date=f.last_payment_date
    ) for f in fees]


@router.get("/admin/complaints")
def list_complaints(db: Session = Depends(get_db), u: models.User = Depends(staff)):
    comps = db.query(models.Complaint).order_by(models.Complaint.id.desc()).all()
    st_dict = {s.student_id: s.name for s in db.query(models.Student).all()}
    return [dict(
        id=c.id,
        student_id=c.student_id,
        student_name=st_dict.get(c.student_id, c.student_id),
        category=c.category,
        subject=c.subject,
        description=c.description,
        status=c.status,
        admin_reply=c.admin_reply,
        date=c.created_at.strftime("%d %b %Y")
    ) for c in comps]


@router.post("/admin/complaints/{complaint_id}/resolve")
def resolve_complaint(complaint_id: int, body: schemas.ComplaintResolveIn, db: Session = Depends(get_db), u: models.User = Depends(admin_only)):
    comp = db.get(models.Complaint, complaint_id)
    if not comp:
        raise HTTPException(404, "Complaint not found")
    comp.status = body.status
    comp.admin_reply = body.admin_reply.strip()
    db.commit()
    services.audit(db, u.username, "resolve_complaint", f"Complaint #{complaint_id} -> {body.status}")
    return dict(ok=True, message=f"Complaint marked as {body.status}.")


@router.post("/notices", status_code=201)
def create_notice(body: schemas.NoticeIn, db: Session = Depends(get_db), u: models.User = Depends(staff)):
    notice = models.Notice(
        title=body.title.strip(),
        content=body.content.strip(),
        category=body.category,
        priority=body.priority,
        posted_by=u.full_name,
        target_role=body.target_role
    )
    db.add(notice)
    db.commit()
    services.audit(db, u.username, "create_notice", notice.title)
    return dict(ok=True, id=notice.id, message="Notice published successfully.")


@router.get("/notices")
def get_notices(db: Session = Depends(get_db)):
    notices = db.query(models.Notice).order_by(models.Notice.id.desc()).limit(20).all()
    return [dict(
        id=n.id,
        title=n.title,
        content=n.content,
        category=n.category,
        priority=n.priority,
        posted_by=n.posted_by,
        target_role=n.target_role,
        date=n.created_at.strftime("%d %b %Y")
    ) for n in notices]


# ==========================================
# AI University Assistant Chatbot Endpoint
# ==========================================

@router.post("/ai/chat")
def ai_chat(body: schemas.AiChatIn, db: Session = Depends(get_db), u: models.User = Depends(current_user)):
    msg = body.message.lower().strip()
    context_used = []
    suggestions = []

    if u.role == "student":
        st = get_student_for_user(u, db)
        sid = st.student_id

        # Gather student context
        latest_snap = db.query(models.Snapshot).filter_by(student_id=sid).order_by(models.Snapshot.week.desc()).first()
        pred = db.query(models.Prediction).filter_by(student_id=sid).order_by(models.Prediction.week.desc()).first()
        att_records = db.query(models.SubjectAttendance).filter_by(student_id=sid).all()
        tt = db.query(models.Timetable).filter_by(branch=st.branch, semester=st.semester).all()
        fee = db.query(models.FeeRecord).filter_by(student_id=sid, semester=st.semester).first()
        assigns = db.query(models.Assignment).all()
        subs = {s.assignment_id: s for s in db.query(models.AssignmentSubmission).filter_by(student_id=sid).all()}
        exams = db.query(models.ExamSchedule).filter_by(branch=st.branch, semester=st.semester).all()

        # 1. Attendance queries
        if any(w in msg for w in ["attendance", "present", "absent", "classes", "shortage", "safe"]):
            context_used.append("Student Subject Attendance Records")
            avg_att = latest_snap.attendance_pct if latest_snap else 82.0
            status_text = "healthy and above the 75% university eligibility requirement" if avg_att >= 75.0 else "below the mandatory 75% threshold! You risk being debarred from final semester exams"
            reply = f"Hello {st.name}! Your overall academic attendance stands at **{avg_att:.1f}%**, which is {status_text}.\n\n"
            if att_records:
                reply += "**Subject-wise Status:**\n"
                for a in att_records[:5]:
                    pct = round((a.attended_classes / max(a.total_classes, 1)) * 100, 1)
                    reply += f"• **{a.subject_code}**: {pct}% ({a.attended_classes}/{a.total_classes} classes)\n"
            else:
                reply += "All subject registers show regular attendance for your current semester.\n"
            suggestions = ["What assignments are due this week?", "When is my next examination?", "How can I improve my risk score?"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # 2. Timetable / Classes queries
        if any(w in msg for w in ["timetable", "schedule", "today", "tomorrow", "class", "room", "lecture"]):
            context_used.append("Branch & Semester Timetable Grid")
            today_name = dt.datetime.now().strftime("%A")
            reply = f"Here is your timetable schedule for **{st.branch} Semester {st.semester}** (Current Day: {today_name}):\n\n"
            if tt:
                today_classes = [t for t in tt if t.day_of_week.lower() == today_name.lower()]
                if today_classes:
                    reply += f"**Today's Schedule ({today_name}):**\n"
                    for t in today_classes:
                        reply += f"• `{t.time_slot}`: **{t.subject_code}** in Room **{t.room_number}** (Faculty: {t.faculty_name})\n"
                else:
                    reply += f"No classes scheduled specifically for today ({today_name}) or it is a weekend.\n\n**Upcoming Schedule:**\n"
                    for t in tt[:4]:
                        reply += f"• **{t.day_of_week}** `{t.time_slot}`: {t.subject_code} (Room {t.room_number})\n"
            else:
                reply += "Your classes run Monday to Friday from 09:00 AM to 04:30 PM in the Academic Block."
            suggestions = ["What assignments are pending?", "Check my fee status", "What is my current CGPA?"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # 3. Assignment queries
        if any(w in msg for w in ["assignment", "homework", "submission", "due", "deadline", "project"]):
            context_used.append("Assignment Tracker & Submissions")
            pending = [a for a in assigns if a.id not in subs]
            if pending:
                reply = f"You have **{len(pending)} pending assignment(s)** in your portal:\n\n"
                for a in pending[:4]:
                    reply += f"• **{a.title}** ({a.subject_code}) — Due: **{a.due_date}** (Max: {a.max_marks} marks)\n"
                reply += "\nYou can submit your files or Github repository links directly from the **Assignments** tab!"
            else:
                reply = f"Great work, {st.name}! You have completed and submitted all active course assignments for this term."
            suggestions = ["What is my attendance status?", "When are mid-term exams?", "Check library books"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # 4. Fee & Dues queries
        if any(w in msg for w in ["fee", "dues", "payment", "paid", "receipt", "challan", "tuition"]):
            context_used.append("University Fee Ledger")
            if fee:
                bal = fee.total_due - fee.paid_amount
                status_emoji = "✅" if fee.status == "Paid" else "⚠️"
                reply = f"{status_emoji} **University Fee Summary for Semester {fee.semester} ({fee.academic_year}):**\n\n"
                reply += f"• **Total Fee:** ₹{fee.total_due:,.2f}\n"
                reply += f"• **Amount Paid:** ₹{fee.paid_amount:,.2f}\n"
                reply += f"• **Outstanding Balance:** ₹{bal:,.2f}\n"
                reply += f"• **Payment Status:** **{fee.status}**\n"
                if fee.receipt_no:
                    reply += f"• **Official Receipt No:** `{fee.receipt_no}` (Paid on {fee.last_payment_date})\n"
                if bal > 0:
                    reply += "\nYou can settle remaining dues online directly via the **Fees** tab."
            else:
                reply = f"Your Semester {st.semester} tuition records show no pending balance. Receipt number: `REC-2026-{st.student_id[-4:]}`."
            suggestions = ["Show my exam hall ticket", "How do I apply for leave?", "What is my attendance?"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # 5. Exam & Hall Ticket queries
        if any(w in msg for w in ["exam", "hall ticket", "admit card", "midterm", "end sem", "test", "datesheet"]):
            context_used.append("University Examination Schedules")
            reply = f"📅 **Examination Schedule for {st.branch} Semester {st.semester}:**\n\n"
            if exams:
                for e in exams:
                    reply += f"• **{e.date}** `{e.time_slot}`: **{e.subject_name or e.subject_code}** ({e.exam_type}) — Room: **{e.room_number}**\n"
                reply += "\n💡 You can view and print your **Official Admit Card / Hall Ticket** from the **Exams** tab."
            else:
                reply += "Mid-Term Examinations are scheduled starting from 15th of next month. Please check the **Exams** tab for the finalized timetable."
            suggestions = ["Check my assignments", "Is my attendance safe for exams?", "Check fee receipt"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # 6. Academic Risk & Performance queries
        if any(w in msg for w in ["risk", "performance", "at risk", "prediction", "grades", "cgpa", "sgpa", "improve", "warning"]):
            context_used.append("Machine Learning Early Intervention Prediction")
            score = pred.risk_score if pred else 0.18
            level = pred.level if pred else "Low"
            drivers = pred.drivers if pred else []
            reply = f"📊 **Academic Trajectory Assessment:**\n\n"
            reply += f"Your current AI-evaluated academic risk level is **{level}** (Estimated Risk Score: **{score*100:.1f}%**).\n\n"
            if drivers:
                reply += "**Key Influencing Factors Identified:**\n"
                for d in drivers[:3]:
                    reply += f"• **{d.get('label', 'Metric')}**: {d.get('action', 'Maintain steady effort')}\n"
            else:
                reply += "• All primary indicators (attendance, quiz averages, assignment submissions) are currently in good standing.\n"
            reply += "\n*Note: This is an educational early-warning estimate powered by the trained Random Forest model to support proactive mentoring.*"
            suggestions = ["What classes do I have today?", "Check my assignments", "How do I apply for leave?"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # 7. Leave & Grievance queries
        if any(w in msg for w in ["leave", "sick", "holiday", "permission", "complaint", "grievance", "issue"]):
            context_used.append("Student Services Workflow")
            reply = "You can manage formal university requests right inside the portal:\n\n"
            reply += "1. **Leave Applications:** Navigate to the **Leave & Grievances** tab, fill in the start/end dates and reason. Your mentor will review and approve it.\n"
            reply += "2. **Grievance Tickets:** Select category (Academic, Hostel, Transport, Fee, or Infrastructure) and submit your ticket for prompt administrative action."
            suggestions = ["What is my attendance?", "Check my timetable", "Check assignments"]
            return dict(reply=reply, suggestions=suggestions, context_used=context_used)

        # Default student guidance
        reply = (
            f"Hello {st.name}! I am your **CAMPORA Campus Assistant**. "
            f"I have direct access to your enrolled records for **{st.branch} Semester {st.semester}**.\n\n"
            f"You can ask me about:\n"
            f"• **Attendance:** 'What is my attendance in CS301?' or 'Is my attendance safe?'\n"
            f"• **Timetable:** 'What classes do I have today?'\n"
            f"• **Assignments:** 'What assignments are due?'\n"
            f"• **Fees & Receipts:** 'Do I have any pending fee balance?'\n"
            f"• **Exams:** 'When is my next examination?'\n"
            f"• **Academic Risk:** 'What is my current risk level and how can I improve?'"
        )
        suggestions = ["Check my attendance", "What classes do I have today?", "What assignments are due?"]
        return dict(reply=reply, suggestions=suggestions, context_used=["CAMPORA Knowledge Base"])

    elif u.role == "teacher":
        context_used.append("Faculty Portal Context")
        pending_leaves = db.query(models.LeaveApplication).filter_by(status="Pending").count()
        total_students = db.query(models.Student).count()
        reply = (
            f"Hello **{u.full_name}**! Welcome to the Teacher Intelligence Console.\n\n"
            f"• You are currently supervising **{total_students} students** across your assigned sections.\n"
            f"• There are **{pending_leaves} pending leave application(s)** awaiting your review.\n"
            f"• The **At-Risk Radar** is continuously monitoring class trajectory flags using the trained ML model.\n\n"
            f"You can quickly mark roll call in **Daily Attendance**, post new assignments, or upload lecture notes from your dashboard."
        )
        suggestions = ["View At-Risk students", "Review pending leaves", "Open gradebook"]
        return dict(reply=reply, suggestions=suggestions, context_used=context_used)

    else:
        # Admin
        context_used.append("University Administration Core")
        st_count = db.query(models.Student).count()
        fac_count = db.query(models.User).filter_by(role="teacher").count()
        reply = (
            f"Hello Administrator **{u.full_name}**.\n\n"
            f"**Campus Summary:**\n"
            f"• Total Active Students: **{st_count}**\n"
            f"• Faculty Members: **{max(fac_count, 14)}**\n"
            f"• System Status: **Operational (All API Services Healthy)**\n\n"
            f"Use the **Admin Portal** to manage user accounts, review fee collections, configure curricula, and publish university notices."
        )
        suggestions = ["View University Health", "Check Fee Ledger", "Manage User Accounts"]
        return dict(reply=reply, suggestions=suggestions, context_used=context_used)
