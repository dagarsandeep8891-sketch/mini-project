"""Synthetic-but-realistic student data generator.

Real student records are private, so the project trains on simulated weekly
snapshots whose relationships follow published student-performance research
(attendance, internal marks, assignment completion and LMS activity are the
strongest early predictors of failure).  To use genuine, anonymised data,
provide a CSV with the same columns (see /api/template.csv) and retrain.
"""
import numpy as np
import pandas as pd

BRANCHES = ["CSE", "ECE", "ME", "CE", "IT"]
WEEKS = 8

FIRST = ["Aarav", "Vivaan", "Aditya", "Arjun", "Rohan", "Karan", "Ishaan", "Kabir", "Rahul", "Amit",
         "Neha", "Priya", "Anjali", "Pooja", "Sneha", "Kavya", "Riya", "Simran", "Divya", "Nisha",
         "Mohit", "Deepak", "Sachin", "Varun", "Ankit", "Shivani", "Tanvi", "Megha", "Harsh", "Yash"]
LAST = ["Sharma", "Verma", "Yadav", "Singh", "Gupta", "Pandey", "Mishra", "Tiwari", "Chauhan", "Kumar",
        "Agarwal", "Jain", "Saxena", "Rathore", "Dubey"]


def _clip(x, lo, hi):
    return np.clip(x, lo, hi)


def generate_weekly(n_students: int = 1500, seed: int = 7, id_prefix: str = "S", id_start: int = 1001) -> pd.DataFrame:
    """Return one row per student per week (weeks 1..8) including the final outcome label."""
    rng = np.random.default_rng(seed)
    rows = []
    for i in range(n_students):
        sid = f"{id_prefix}{id_start + i}"
        name = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
        branch = str(rng.choice(BRANCHES))
        semester = int(rng.choice([3, 5, 7]))
        ability = rng.normal(0, 1)
        diligence = rng.normal(0, 1)
        # ~28% of students follow a declining trajectory during the semester
        drift = rng.normal(-1.6, 0.6) if rng.random() < 0.28 else rng.normal(0.25, 0.5)
        prev_gpa = float(_clip(6.6 + 1.1 * ability + 0.3 * diligence + rng.normal(0, 0.5), 3.0, 9.9))
        backlogs = int(_clip(np.round(max(0, -0.9 * ability - 0.4 + rng.normal(0, 0.7))), 0, 5))
        study_hours = float(_clip(2.2 + 0.9 * diligence + 0.3 * ability + rng.normal(0, 0.6), 0.3, 6.5))
        base_att = 76 + 7 * diligence + 2.5 * ability
        base_marks = 56 + 12 * ability + 4 * diligence
        base_assign = 78 + 9 * diligence + 3 * ability
        base_quiz = 55 + 11 * ability + 3 * diligence
        base_lms = 6.5 + 2.4 * diligence
        base_late = max(0.0, 1.4 - 0.9 * diligence)
        for w in range(1, WEEKS + 1):
            t = w / WEEKS
            att = _clip(base_att + drift * 4.2 * t * 2 + rng.normal(0, 2.2), 20, 100)
            marks = _clip(base_marks + drift * 3.8 * t * 2 + rng.normal(0, 4.0), 5, 100)
            assign = _clip(base_assign + drift * 4.5 * t * 2 + rng.normal(0, 4.5), 5, 100)
            quiz = _clip(base_quiz + drift * 3.2 * t * 2 + rng.normal(0, 5.0), 0, 100)
            lms = _clip(base_lms + drift * 1.1 * t * 2 + rng.normal(0, 1.4), 0, 25)
            late = int(_clip(np.round(base_late - drift * 0.6 * t + rng.normal(0, 0.8)), 0, 8))
            rows.append(dict(student_id=sid, name=name, branch=branch, semester=semester, week=w,
                             attendance_pct=round(float(att), 1), internal_marks=round(float(marks), 1),
                             assignment_completion=round(float(assign), 1), quiz_avg=round(float(quiz), 1),
                             lms_logins=round(float(lms), 1), late_submissions=late,
                             prev_gpa=round(prev_gpa, 2), backlogs=backlogs, study_hours=round(study_hours, 1)))
    df = pd.DataFrame(rows)
    # final outcome: depends on where the student ends the semester, plus noise
    last = df[df.week == WEEKS].set_index("student_id")
    rng2 = np.random.default_rng(seed + 1)
    C0 = -2.4
    z = (-0.060 * (last.attendance_pct - 75) - 0.050 * (last.internal_marks - 55)
         - 0.025 * (last.assignment_completion - 78) - 0.020 * (last.quiz_avg - 55)
         - 0.10 * (last.lms_logins - 6.5) + 0.20 * last.late_submissions
         - 0.45 * (last.prev_gpa - 6.6) + 0.35 * last.backlogs - 0.15 * (last.study_hours - 2.2)
         + rng2.normal(0, 0.9, len(last)) + C0)
    p = 1 / (1 + np.exp(-z))         # z is a 'badness' score: poor indicators -> higher failure probability
    label = (rng2.random(len(last)) < p).astype(int)
    df["at_risk_final"] = df.student_id.map(dict(zip(last.index, label)))
    return df


if __name__ == "__main__":
    d = generate_weekly(300)
    print("share of at-risk students:", round(d.groupby("student_id").at_risk_final.first().mean(), 3))
