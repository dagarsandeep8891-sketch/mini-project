import datetime as dt
from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey, Text, Boolean, JSON, UniqueConstraint, text
from sqlalchemy.orm import relationship
from .database import Base


def now():
    return dt.datetime.now(dt.timezone.utc)


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    password_hash = Column(String(300), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(String(20), nullable=False)             # admin | hod | teacher | student | parent
    student_id = Column(String(20), ForeignKey("students.student_id"), nullable=True)
    phone = Column(String(20), unique=True, nullable=True, index=True)
    phone_verified = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    department = Column(String(20), nullable=True, index=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("true"))


class ParentStudentLink(Base):
    __tablename__ = "parent_student_links"
    __table_args__ = (UniqueConstraint("parent_user_id", "student_id", name="uq_parent_student"),)
    id = Column(Integer, primary_key=True)
    parent_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = Column(String(20), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False, index=True)
    relationship_type = Column(String(30), nullable=False, default="Parent", server_default="Parent")
    verified = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class OtpChallenge(Base):
    __tablename__ = "otp_challenges"
    id = Column(Integer, primary_key=True)
    phone = Column(String(20), nullable=False, index=True)
    purpose = Column(String(20), nullable=False, default="login", server_default="login")
    otp_hash = Column(String(128), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    attempts = Column(Integer, nullable=False, default=0, server_default="0")
    max_attempts = Column(Integer, nullable=False, default=5, server_default="5")
    consumed = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)


class Student(Base):
    __tablename__ = "students"
    student_id = Column(String(20), primary_key=True)
    name = Column(String(100), nullable=False)
    branch = Column(String(20), nullable=False)
    semester = Column(Integer, nullable=False)
    snapshots = relationship("Snapshot", back_populates="student", cascade="all, delete-orphan")


class Snapshot(Base):
    """Weekly record of marks, attendance and behaviour for one student."""
    __tablename__ = "snapshots"
    __table_args__ = (UniqueConstraint("student_id", "week"),)
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    week = Column(Integer, nullable=False)
    attendance_pct = Column(Float, nullable=False)
    internal_marks = Column(Float, nullable=False)
    assignment_completion = Column(Float, nullable=False)
    quiz_avg = Column(Float, nullable=False)
    lms_logins = Column(Float, nullable=False)
    late_submissions = Column(Integer, nullable=False)
    prev_gpa = Column(Float, nullable=False)
    backlogs = Column(Integer, nullable=False)
    study_hours = Column(Float, nullable=False)
    student = relationship("Student", back_populates="snapshots")


class Prediction(Base):
    __tablename__ = "predictions"
    __table_args__ = (UniqueConstraint("student_id", "week"),)
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    week = Column(Integer, nullable=False)
    risk_score = Column(Float, nullable=False)
    level = Column(String(10), nullable=False)             # Low | Moderate | High
    drivers = Column(JSON, nullable=False)                 # top reasons (SHAP)
    created_at = Column(DateTime, default=now)


class Intervention(Base):
    __tablename__ = "interventions"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    teacher = Column(String(100), nullable=False)
    assigned_to_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    action = Column(Text, nullable=False)
    status = Column(String(20), default="Planned")          # Planned | In Progress | Done
    priority = Column(String(20), nullable=False, default="Medium", server_default="Medium")  # Low | Medium | High
    due_date = Column(Date, nullable=True)
    outcome = Column(Text, default="")
    created_at = Column(DateTime, default=now)
    updated_at = Column(DateTime(timezone=True), nullable=True, onupdate=now)


class Alert(Base):
    __tablename__ = "alerts"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    week = Column(Integer, nullable=False)
    message = Column(String(300), nullable=False)
    is_read = Column(Boolean, default=False)
    acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    acknowledged_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    escalated_at = Column(DateTime(timezone=True), nullable=True)
    escalation_status = Column(String(20), nullable=False, default="pending", server_default="pending")
    created_at = Column(DateTime, default=now)


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    endpoint = Column(Text, unique=True, nullable=False)
    p256dh = Column(String(255), nullable=False)
    auth = Column(String(255), nullable=False)
    user_agent = Column(String(255), nullable=False, default="")
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    failure_count = Column(Integer, nullable=False, default=0, server_default="0")
    last_error = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)
    updated_at = Column(DateTime(timezone=True), nullable=True, onupdate=now)


class NotificationDelivery(Base):
    __tablename__ = "notification_deliveries"
    id = Column(Integer, primary_key=True)
    alert_id = Column(Integer, ForeignKey("alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(20), nullable=False)  # web_push | email
    recipient_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    subscription_id = Column(Integer, ForeignKey("push_subscriptions.id", ondelete="SET NULL"), nullable=True, index=True)
    delivery_key = Column(String(120), unique=True, nullable=False)
    delivery_status = Column(String(20), nullable=False, default="pending", server_default="pending", index=True)  # pending | processing | sent | failed
    attempts = Column(Integer, nullable=False, default=0, server_default="0")
    next_retry_at = Column(DateTime(timezone=True), nullable=True, index=True)
    last_error = Column(String(255), nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=now)
    updated_at = Column(DateTime(timezone=True), nullable=True, onupdate=now)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True)
    username = Column(String(50))
    event = Column(String(50))
    detail = Column(String(300), default="")
    created_at = Column(DateTime, default=now)


# ==========================================
# UniConnect University Management Models
# ==========================================

class Subject(Base):
    __tablename__ = "subjects"
    code = Column(String(20), primary_key=True)                 # e.g., CS301
    name = Column(String(100), nullable=False)                 # e.g., Data Structures & Algorithms
    branch = Column(String(20), nullable=False)                # CSE | ECE | IT | ME | CE
    semester = Column(Integer, nullable=False)                 # 1 to 8
    credits = Column(Integer, default=4)
    faculty_name = Column(String(100), nullable=False)


class SubjectAttendance(Base):
    __tablename__ = "subject_attendance"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    subject_code = Column(String(20), ForeignKey("subjects.code"), nullable=False)
    total_classes = Column(Integer, default=0)
    attended_classes = Column(Integer, default=0)
    last_updated = Column(DateTime, default=now)


class AcademicResult(Base):
    __tablename__ = "academic_results"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    semester = Column(Integer, nullable=False)
    sgpa = Column(Float, nullable=False)
    cgpa = Column(Float, nullable=False)
    total_credits = Column(Integer, default=24)
    grade_details = Column(JSON, nullable=False)               # list of {subject_code, subject_name, credits, grade, points}


class Timetable(Base):
    __tablename__ = "timetable"
    id = Column(Integer, primary_key=True)
    branch = Column(String(20), nullable=False)
    semester = Column(Integer, nullable=False)
    day_of_week = Column(String(15), nullable=False)           # Monday, Tuesday, ...
    time_slot = Column(String(30), nullable=False)             # 09:00 - 10:00 AM
    subject_code = Column(String(20), nullable=False)
    room_number = Column(String(20), nullable=False)
    faculty_name = Column(String(100), nullable=False)


class Assignment(Base):
    __tablename__ = "assignments"
    id = Column(Integer, primary_key=True)
    subject_code = Column(String(20), nullable=False)
    title = Column(String(150), nullable=False)
    description = Column(Text, default="")
    due_date = Column(String(30), nullable=False)
    max_marks = Column(Integer, default=100)
    created_by = Column(String(100), default="Faculty")
    created_at = Column(DateTime, default=now)


class AssignmentSubmission(Base):
    __tablename__ = "assignment_submissions"
    id = Column(Integer, primary_key=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=False)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    submitted_at = Column(DateTime, default=now)
    content_url = Column(String(300), default="")
    status = Column(String(20), default="Submitted")           # Submitted | Graded | Late
    grade = Column(Float, nullable=True)
    feedback = Column(Text, default="")


class StudyMaterial(Base):
    __tablename__ = "study_materials"
    id = Column(Integer, primary_key=True)
    subject_code = Column(String(20), nullable=False)
    title = Column(String(150), nullable=False)
    category = Column(String(50), default="Notes")             # Notes | Lecture Slides | Syllabus | Reference Book
    file_url = Column(String(300), default="")
    uploaded_by = Column(String(100), default="Faculty")
    uploaded_at = Column(DateTime, default=now)


class FeeRecord(Base):
    __tablename__ = "fee_records"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    semester = Column(Integer, nullable=False)
    academic_year = Column(String(20), default="2026-27")
    total_due = Column(Float, default=65000.0)
    paid_amount = Column(Float, default=65000.0)
    status = Column(String(20), default="Paid")                # Paid | Pending | Partial
    last_payment_date = Column(String(30), default="")
    receipt_no = Column(String(50), default="")


class ExamSchedule(Base):
    __tablename__ = "exam_schedules"
    id = Column(Integer, primary_key=True)
    branch = Column(String(20), nullable=False)
    semester = Column(Integer, nullable=False)
    subject_code = Column(String(20), nullable=False)
    subject_name = Column(String(100), default="")
    exam_type = Column(String(30), default="Mid-Term")         # Mid-Term | End-Semester | Practical
    date = Column(String(30), nullable=False)
    time_slot = Column(String(30), nullable=False)
    room_number = Column(String(20), default="Exam Hall 101")


class Notice(Base):
    __tablename__ = "notices"
    id = Column(Integer, primary_key=True)
    title = Column(String(200), nullable=False)
    content = Column(Text, nullable=False)
    category = Column(String(50), default="General")           # Academic | Exam | Event | Placement | Administrative
    priority = Column(String(20), default="Normal")            # High | Normal | Low
    posted_by = Column(String(100), default="Registrar Office")
    target_role = Column(String(20), default="all")            # all | student | teacher
    created_at = Column(DateTime, default=now)


class LeaveApplication(Base):
    __tablename__ = "leave_applications"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    start_date = Column(String(30), nullable=False)
    end_date = Column(String(30), nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(20), default="Pending")             # Pending | Approved | Rejected
    reviewed_by = Column(String(100), default="")
    review_remarks = Column(Text, default="")
    created_at = Column(DateTime, default=now)


class Complaint(Base):
    __tablename__ = "complaints"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    category = Column(String(50), default="Academic")          # Academic | Hostel | Transport | Fee | Infrastructure | Library
    subject = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    status = Column(String(20), default="Open")                # Open | In Progress | Resolved
    admin_reply = Column(Text, default="")
    created_at = Column(DateTime, default=now)


class LibraryRecord(Base):
    __tablename__ = "library_records"
    id = Column(Integer, primary_key=True)
    student_id = Column(String(20), ForeignKey("students.student_id"), index=True, nullable=False)
    book_title = Column(String(150), nullable=False)
    author = Column(String(100), default="")
    isbn = Column(String(30), default="")
    issue_date = Column(String(30), nullable=False)
    due_date = Column(String(30), nullable=False)
    return_date = Column(String(30), default="")
    fine_amount = Column(Float, default=0.0)
    status = Column(String(20), default="Issued")              # Issued | Returned | Overdue


class CampusEvent(Base):
    __tablename__ = "campus_events"
    id = Column(Integer, primary_key=True)
    title = Column(String(150), nullable=False)
    description = Column(Text, default="")
    category = Column(String(50), default="Technical")         # Cultural | Technical | Sports | Workshop
    date = Column(String(30), nullable=False)
    venue = Column(String(100), default="Auditorium")
    organizer = Column(String(100), default="Student Council")


class Placement(Base):
    __tablename__ = "placements"
    id = Column(Integer, primary_key=True)
    company_name = Column(String(100), nullable=False)
    role = Column(String(100), nullable=False)
    package_lpa = Column(Float, nullable=False)
    eligible_branches = Column(JSON, default=list)             # ["CSE", "IT", "ECE"]
    min_cgpa = Column(Float, default=6.5)
    deadline = Column(String(30), nullable=False)
    status = Column(String(20), default="Open")                # Open | Closed | In Progress
