"""Feature engineering shared by training and the live API."""
import pandas as pd

BASE = ["attendance_pct", "internal_marks", "assignment_completion", "quiz_avg", "lms_logins",
        "late_submissions", "prev_gpa", "backlogs", "study_hours"]
FEATURES = BASE + ["attendance_trend", "marks_trend"]
LAG = 3  # trend = change over the last 3 weeks

LABELS = {
    "attendance_pct": "Attendance", "internal_marks": "Internal marks", "assignment_completion": "Assignment completion",
    "quiz_avg": "Quiz average", "lms_logins": "LMS activity", "late_submissions": "Late submissions",
    "prev_gpa": "Previous GPA", "backlogs": "Backlogs", "study_hours": "Study hours / day",
    "attendance_trend": "Attendance trend", "marks_trend": "Marks trend",
}
UNITS = {"attendance_pct": "%", "internal_marks": "%", "assignment_completion": "%", "quiz_avg": "%",
         "lms_logins": " logins/wk", "late_submissions": "", "prev_gpa": "", "backlogs": "",
         "study_hours": " h", "attendance_trend": " pts", "marks_trend": " pts"}
ACTIONS = {
    "attendance_pct": "Meet the student about absences and agree an attendance recovery plan.",
    "internal_marks": "Arrange remedial sessions on weak topics before the next internal test.",
    "assignment_completion": "Set short assignment checkpoints and follow up weekly.",
    "quiz_avg": "Give extra practice quizzes and review mistakes together.",
    "lms_logins": "Encourage regular LMS use; share recorded lectures and notes.",
    "late_submissions": "Discuss time management; offer a submission planner.",
    "prev_gpa": "Pair the student with a peer mentor for foundation topics.",
    "backlogs": "Plan a backlog-clearing schedule with the mentor.",
    "study_hours": "Help build a daily study timetable.",
    "attendance_trend": "Attendance is falling; check early for personal or health issues.",
    "marks_trend": "Marks are falling; schedule a one-to-one academic review.",
}
STUDENT_TIPS = {
    "attendance_pct": "Aim to attend every class this week; talk to your mentor if something is stopping you.",
    "internal_marks": "Ask your teacher for extra practice on the topics you found hard before the next internal test.",
    "assignment_completion": "Break assignments into small daily steps and submit each one on time.",
    "quiz_avg": "Retry past quizzes and review each mistake; short daily practice helps most.",
    "lms_logins": "Log in to the LMS a few times a week to watch lectures and read notes.",
    "late_submissions": "Plan deadlines on a calendar and start two days early.",
    "prev_gpa": "Revisit foundation topics with a friend or peer mentor.",
    "backlogs": "Make a plan with your mentor to clear backlogs one subject at a time.",
    "study_hours": "Set a fixed daily study slot; even 30 minutes more each day makes a difference.",
    "attendance_trend": "Your attendance has been dropping. Reach out early if you are facing a problem.",
    "marks_trend": "Your marks have been dropping. Book a one-to-one session with your teacher.",
}


def add_trends(df: pd.DataFrame) -> pd.DataFrame:
    """df: one row per student-week. Adds attendance_trend / marks_trend (change vs LAG weeks earlier)."""
    df = df.sort_values(["student_id", "week"]).copy()
    g = df.groupby("student_id")
    df["attendance_trend"] = (df.attendance_pct - g.attendance_pct.shift(LAG)).fillna(0.0)
    df["marks_trend"] = (df.internal_marks - g.internal_marks.shift(LAG)).fillna(0.0)
    return df
