import datetime as dt
from typing import Literal
from pydantic import BaseModel, Field


VALID_INTERVENTION_STATUSES = ("Planned", "In Progress", "Done")
VALID_INTERVENTION_PRIORITIES = ("Low", "Medium", "High")


class LoginIn(BaseModel):
    username: str
    password: str


class InterventionIn(BaseModel):
    student_id: str
    action: str = Field(min_length=3, max_length=500)
    assigned_to_user_id: int | None = None
    due_date: dt.date | None = None
    priority: Literal["Low", "Medium", "High"] = "Medium"


class InterventionUpdate(BaseModel):
    status: str | None = None
    outcome: str | None = Field(default=None, max_length=500)
    assigned_to_user_id: int | None = None
    due_date: dt.date | None = None
    priority: Literal["Low", "Medium", "High"] | None = None


class UserIn(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=100)
    full_name: str
    role: str
    student_id: str | None = None
    department: str | None = None
    phone: str | None = Field(default=None, max_length=20)
    student_ids: list[str] = Field(default_factory=list)
    relationship_type: str = Field(default="Parent", max_length=30)


class UserUpdateIn(BaseModel):
    is_active: bool | None = None
    role: str | None = None
    department: str | None = None


class ParentLinkIn(BaseModel):
    parent_username: str | None = None
    parent_user_id: int | None = None
    student_id: str = Field(min_length=2, max_length=20)
    relationship_type: str = Field(default="Parent", max_length=30)


class ParentLinkVerifyIn(BaseModel):
    verified: bool


class IndividualPredictionIn(BaseModel):
    attendance_pct: float = Field(..., ge=0.0, le=100.0, description="Attendance percentage (0-100)")
    internal_marks: float = Field(..., ge=0.0, le=100.0, description="Internal marks percentage (0-100)")
    assignment_completion: float = Field(..., ge=0.0, le=100.0, description="Assignment completion percentage (0-100)")
    quiz_avg: float = Field(..., ge=0.0, le=100.0, description="Quiz average percentage (0-100)")
    lms_logins: float = Field(..., ge=0.0, le=60.0, description="Weekly LMS logins (0-60)")
    late_submissions: int = Field(..., ge=0, le=50, description="Number of late submissions (0-50)")
    prev_gpa: float = Field(..., ge=0.0, le=10.0, description="Previous GPA (0-10)")
    backlogs: int = Field(..., ge=0, le=20, description="Active backlog count (0-20)")
    study_hours: float = Field(..., ge=0.0, le=16.0, description="Daily self-study hours (0-16)")
    attendance_trend: float = Field(default=0.0, ge=-100.0, le=100.0, description="Change in attendance vs last month")
    marks_trend: float = Field(default=0.0, ge=-100.0, le=100.0, description="Change in marks vs last month")


# ---------- UniConnect Schemas ----------

class LeaveApplicationIn(BaseModel):
    start_date: str = Field(..., min_length=4, max_length=30)
    end_date: str = Field(..., min_length=4, max_length=30)
    reason: str = Field(..., min_length=5, max_length=500)


class LeaveReviewIn(BaseModel):
    status: str = Field(..., pattern="^(Approved|Rejected)$")
    remarks: str = Field(default="", max_length=300)


class ComplaintIn(BaseModel):
    category: str = Field(default="Academic", max_length=50)
    subject: str = Field(..., min_length=3, max_length=150)
    description: str = Field(..., min_length=10, max_length=1000)


class ComplaintResolveIn(BaseModel):
    status: str = Field(..., pattern="^(In Progress|Resolved)$")
    admin_reply: str = Field(..., min_length=2, max_length=500)


class AssignmentCreateIn(BaseModel):
    subject_code: str = Field(..., min_length=2, max_length=20)
    title: str = Field(..., min_length=3, max_length=150)
    description: str = Field(default="", max_length=1000)
    due_date: str = Field(..., min_length=4, max_length=30)
    max_marks: int = Field(default=100, ge=10, le=200)


class AssignmentSubmissionIn(BaseModel):
    content_url: str = Field(..., min_length=3, max_length=300)


class AssignmentGradeIn(BaseModel):
    grade: float = Field(..., ge=0.0, le=200.0)
    feedback: str = Field(default="", max_length=500)


class AttendanceItem(BaseModel):
    student_id: str
    status: str = Field(..., pattern="^(Present|Absent|Late)$")


class AttendanceMarkBatchIn(BaseModel):
    subject_code: str
    date: str
    records: list[AttendanceItem]


class NoticeIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    content: str = Field(..., min_length=5, max_length=2000)
    category: str = Field(default="General", max_length=50)
    priority: str = Field(default="Normal", pattern="^(High|Normal|Low)$")
    target_role: str = Field(default="all", pattern="^(all|student|teacher)$")


class FeePaymentIn(BaseModel):
    amount: float = Field(..., gt=0)
    payment_method: str = Field(default="Online Gateway")


class StudyMaterialIn(BaseModel):
    subject_code: str = Field(..., min_length=2, max_length=20)
    title: str = Field(..., min_length=3, max_length=150)
    category: str = Field(default="Notes", max_length=50)
    file_url: str = Field(default="", max_length=300)


class AiChatIn(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)


class IdVerifyIn(BaseModel):
    qr_data: str | None = None
    student_id: str | None = None


class PushSubscriptionKeysIn(BaseModel):
    p256dh: str = Field(..., min_length=10, max_length=255)
    auth: str = Field(..., min_length=6, max_length=255)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(..., min_length=10, max_length=2000)
    keys: PushSubscriptionKeysIn
    user_agent: str = Field(default="", max_length=255)


class PushUnsubscribeIn(BaseModel):
    endpoint: str | None = Field(default=None, max_length=2000)



