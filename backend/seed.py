"""Create demo users and ~120 students with 8 weeks of data, then run predictions and seed university data.

Run from the backend folder:  python seed.py [--reset]
"""
import sys, random, datetime as dt
from app.database import Base, engine, SessionLocal
from app import models, services
from app.security import hash_password
from ml.data_gen import generate_weekly


def seed_university_data(db):
    # 1. Subjects
    if db.query(models.Subject).count() == 0:
        subjects = [
            models.Subject(code="CS301", name="Data Structures & Algorithms", branch="CSE", semester=5, credits=4, faculty_name="Dr. Meera Iyer"),
            models.Subject(code="CS302", name="Operating Systems", branch="CSE", semester=5, credits=4, faculty_name="Prof. Rajesh Sharma"),
            models.Subject(code="CS303", name="Database Management Systems", branch="CSE", semester=5, credits=4, faculty_name="Dr. Sunita Rao"),
            models.Subject(code="CS304", name="Computer Networks", branch="CSE", semester=5, credits=3, faculty_name="Prof. Amit Verma"),
            models.Subject(code="CS305", name="Artificial Intelligence & ML", branch="CSE", semester=5, credits=4, faculty_name="Dr. Arvind Gupta"),
            models.Subject(code="IT301", name="Web Technologies & Cloud", branch="IT", semester=5, credits=4, faculty_name="Prof. Priya Nair"),
            models.Subject(code="IT302", name="Information Security", branch="IT", semester=5, credits=4, faculty_name="Dr. Vikram Seth"),
            models.Subject(code="EC301", name="Signals & Digital Systems", branch="ECE", semester=5, credits=4, faculty_name="Dr. Kavita Menon"),
            models.Subject(code="EC302", name="Microprocessors & Embedded Sys", branch="ECE", semester=5, credits=4, faculty_name="Prof. Nikhil Deshmukh"),
            models.Subject(code="ME301", name="Thermodynamics & Heat Transfer", branch="ME", semester=5, credits=4, faculty_name="Prof. Suresh Patel"),
            models.Subject(code="CE301", name="Structural Analysis & RCC Design", branch="CE", semester=5, credits=4, faculty_name="Dr. Harish Joshi"),
        ]
        db.add_all(subjects)
        db.commit()
        print("Seeded subjects:", len(subjects))

    # 2. Timetable
    if db.query(models.Timetable).count() == 0:
        tt = [
            models.Timetable(branch="CSE", semester=5, day_of_week="Monday", time_slot="09:00 - 10:00 AM", subject_code="CS301", room_number="301", faculty_name="Dr. Meera Iyer"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Monday", time_slot="10:15 - 11:15 AM", subject_code="CS302", room_number="302", faculty_name="Prof. Rajesh Sharma"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Monday", time_slot="11:30 - 12:30 PM", subject_code="CS303", room_number="Lab 2", faculty_name="Dr. Sunita Rao"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Monday", time_slot="02:00 - 04:00 PM", subject_code="CS305", room_number="AI Lab", faculty_name="Dr. Arvind Gupta"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Tuesday", time_slot="09:00 - 10:00 AM", subject_code="CS304", room_number="301", faculty_name="Prof. Amit Verma"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Tuesday", time_slot="10:15 - 11:15 AM", subject_code="CS301", room_number="301", faculty_name="Dr. Meera Iyer"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Tuesday", time_slot="01:30 - 03:30 PM", subject_code="CS303", room_number="DBMS Lab", faculty_name="Dr. Sunita Rao"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Wednesday", time_slot="09:00 - 10:00 AM", subject_code="CS302", room_number="302", faculty_name="Prof. Rajesh Sharma"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Wednesday", time_slot="10:15 - 11:15 AM", subject_code="CS305", room_number="304", faculty_name="Dr. Arvind Gupta"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Wednesday", time_slot="11:30 - 12:30 PM", subject_code="CS304", room_number="301", faculty_name="Prof. Amit Verma"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Thursday", time_slot="09:00 - 10:00 AM", subject_code="CS305", room_number="304", faculty_name="Dr. Arvind Gupta"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Thursday", time_slot="10:15 - 11:15 AM", subject_code="CS303", room_number="301", faculty_name="Dr. Sunita Rao"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Thursday", time_slot="11:30 - 01:30 PM", subject_code="CS302", room_number="OS Lab", faculty_name="Prof. Rajesh Sharma"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Friday", time_slot="09:00 - 10:00 AM", subject_code="CS301", room_number="301", faculty_name="Dr. Meera Iyer"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Friday", time_slot="10:15 - 11:15 AM", subject_code="CS304", room_number="301", faculty_name="Prof. Amit Verma"),
            models.Timetable(branch="CSE", semester=5, day_of_week="Friday", time_slot="11:30 - 12:30 PM", subject_code="CS302", room_number="302", faculty_name="Prof. Rajesh Sharma"),
        ]
        db.add_all(tt)
        db.commit()
        print("Seeded timetable:", len(tt))

    # 3. Assignments
    if db.query(models.Assignment).count() == 0:
        assigns = [
            models.Assignment(subject_code="CS301", title="AVL Tree & Graph Dijkstra Algorithm", description="Implement self-balancing AVL Tree insertion and Dijkstra shortest path algorithm in C++ or Python with benchmark tests.", due_date="28 Nov 2026", max_marks=100, created_by="Dr. Meera Iyer"),
            models.Assignment(subject_code="CS302", title="Process Scheduling Simulator", description="Simulate Round Robin, Priority, and Shortest Job First scheduling. Plot turnaround time vs waiting time.", due_date="02 Dec 2026", max_marks=100, created_by="Prof. Rajesh Sharma"),
            models.Assignment(subject_code="CS303", title="Normalization & Relational Schema Design", description="Design a BCNF normalized schema for a smart hospital management database with ER diagram and DDL scripts.", due_date="05 Dec 2026", max_marks=100, created_by="Dr. Sunita Rao"),
            models.Assignment(subject_code="CS305", title="Exploratory Data Analysis & Classifier Pipeline", description="Clean and train a classifier on the student dataset with stratified k-fold cross validation and ROC-AUC curve.", due_date="10 Dec 2026", max_marks=100, created_by="Dr. Arvind Gupta"),
        ]
        db.add_all(assigns)
        db.commit()
        print("Seeded assignments:", len(assigns))

    # 4. Study Materials
    if db.query(models.StudyMaterial).count() == 0:
        materials = [
            models.StudyMaterial(subject_code="CS301", title="Complete Unit 1-3 DSA Notes & Pseudo-Code", category="Notes", file_url="https://resources.uniconnect.edu/docs/cs301-dsa-notes.pdf", uploaded_by="Dr. Meera Iyer"),
            models.StudyMaterial(subject_code="CS301", title="Official Syllabus & Learning Outcomes 2026-27", category="Syllabus", file_url="https://resources.uniconnect.edu/docs/cs301-syllabus.pdf", uploaded_by="Dr. Meera Iyer"),
            models.StudyMaterial(subject_code="CS302", title="Operating Systems Concurrency & Semaphores Slides", category="Lecture Slides", file_url="https://resources.uniconnect.edu/docs/cs302-concurrency.pdf", uploaded_by="Prof. Rajesh Sharma"),
            models.StudyMaterial(subject_code="CS303", title="SQL Normalization & Indexing Cheat Sheet", category="Reference Book", file_url="https://resources.uniconnect.edu/docs/cs303-sql-guide.pdf", uploaded_by="Dr. Sunita Rao"),
            models.StudyMaterial(subject_code="CS305", title="Machine Learning Foundations & Decision Trees", category="Notes", file_url="https://resources.uniconnect.edu/docs/cs305-ml-notes.pdf", uploaded_by="Dr. Arvind Gupta"),
        ]
        db.add_all(materials)
        db.commit()
        print("Seeded study materials:", len(materials))

    # 5. Notices
    if db.query(models.Notice).count() == 0:
        notices = [
            models.Notice(title="Mid-Term Examination Schedule Released for Semesters 3 & 5", content="Mid-Term Theory and Practical examinations commence from 25 November 2026. Hall tickets are available for download in the Exam section.", category="Exam", priority="High", posted_by="Controller of Examinations", target_role="all"),
            models.Notice(title="Campus Recruitment Drive 2026: Tier-1 Technology Firms", content="Google, Microsoft, and TCS campus placement drives commence next month. Ensure your CGPA profile and resumes are updated.", category="Placement", priority="High", posted_by="Career & Placement Cell", target_role="student"),
            models.Notice(title="Annual TechFest 'Innovate 2026' Registrations Now Open", content="Register for Hackathons, Robotics, Coding Marathons, and Project Showcases. Cash prizes worth ₹5 Lakhs.", category="Event", priority="Normal", posted_by="Student Affairs Council", target_role="all"),
            models.Notice(title="Semester Tuition Fee Due Date Without Penalty", content="All students are requested to clear any pending semester fee installments before 30 November 2026 to avoid late penalty charges.", category="Academic", priority="Normal", posted_by="Finance & Accounts Dept", target_role="student"),
            models.Notice(title="Library Extended Hours During Examination Month", content="Central Library reading halls will remain open 24x7 from 20 November until the completion of end-semester examinations.", category="General", priority="Low", posted_by="Chief Librarian", target_role="all"),
        ]
        db.add_all(notices)
        db.commit()
        print("Seeded notices:", len(notices))

    # 6. Exam Schedules
    if db.query(models.ExamSchedule).count() == 0:
        exams = [
            models.ExamSchedule(branch="CSE", semester=5, subject_code="CS301", subject_name="Data Structures & Algorithms", exam_type="Mid-Term", date="25 Nov 2026", time_slot="10:00 AM - 12:00 PM", room_number="Hall 101"),
            models.ExamSchedule(branch="CSE", semester=5, subject_code="CS302", subject_name="Operating Systems", exam_type="Mid-Term", date="27 Nov 2026", time_slot="10:00 AM - 12:00 PM", room_number="Hall 102"),
            models.ExamSchedule(branch="CSE", semester=5, subject_code="CS303", subject_name="Database Management Systems", exam_type="Mid-Term", date="29 Nov 2026", time_slot="02:00 PM - 04:00 PM", room_number="Hall 101"),
            models.ExamSchedule(branch="CSE", semester=5, subject_code="CS304", subject_name="Computer Networks", exam_type="Mid-Term", date="02 Dec 2026", time_slot="10:00 AM - 12:00 PM", room_number="Hall 104"),
            models.ExamSchedule(branch="CSE", semester=5, subject_code="CS305", subject_name="Artificial Intelligence & ML", exam_type="Mid-Term", date="04 Dec 2026", time_slot="02:00 PM - 04:00 PM", room_number="Hall 201"),
        ]
        db.add_all(exams)
        db.commit()
        print("Seeded exams:", len(exams))

    # 7. Campus Events
    if db.query(models.CampusEvent).count() == 0:
        events = [
            models.CampusEvent(title="Innovate 2026: 36-Hour National Hackathon", description="Inter-university hackathon focusing on AI for Sustainability, FinTech, and Smart Campus systems.", category="Technical", date="12 Dec 2026", venue="Main University Auditorium", organizer="ACM Student Chapter"),
            models.CampusEvent(title="Guest Lecture: Next-Gen AI in Production Systems", description="Distinguished industry lecture by Dr. S. Ramanathan on scalable machine learning infrastructure.", category="Workshop", date="05 Dec 2026", venue="Seminar Hall 2", organizer="Department of CSE"),
            models.CampusEvent(title="Inter-Branch Cricket Championship 2026", description="Annual 20-over tournament between Engineering Departments.", category="Sports", date="18 Dec 2026", venue="University Sports Complex", organizer="Sports Council"),
            models.CampusEvent(title="Srijan 2026: Annual Cultural Gala", description="Music, dance, theatre and art performances featuring celebrity guest performers.", category="Cultural", date="22 Dec 2026", venue="Open Air Amphitheatre", organizer="Cultural Committee"),
        ]
        db.add_all(events)
        db.commit()
        print("Seeded campus events:", len(events))

    # 8. Placements
    if db.query(models.Placement).count() == 0:
        placements = [
            models.Placement(company_name="Google India", role="Software Engineer - Campus Graduate", package_lpa=24.5, eligible_branches=["CSE", "IT"], min_cgpa=8.0, deadline="15 Dec 2026", status="Open"),
            models.Placement(company_name="Microsoft", role="Cloud Support & Systems Engineer", package_lpa=18.0, eligible_branches=["CSE", "IT", "ECE"], min_cgpa=7.5, deadline="20 Dec 2026", status="Open"),
            models.Placement(company_name="Tata Consultancy Services", role="Digital Innovator & Developer", package_lpa=9.0, eligible_branches=["CSE", "IT", "ECE", "ME", "CE"], min_cgpa=6.5, deadline="28 Dec 2026", status="Open"),
            models.Placement(company_name="L&T Engineering", role="Graduate Engineer Trainee", package_lpa=8.5, eligible_branches=["ME", "CE", "ECE"], min_cgpa=6.8, deadline="08 Jan 2027", status="Open"),
        ]
        db.add_all(placements)
        db.commit()
        print("Seeded placements:", len(placements))

    # 9. Student-level records for all students
    all_students = db.query(models.Student).all()
    assign_ids = [a.id for a in db.query(models.Assignment).all()]
    cse_subs = [s.code for s in db.query(models.Subject).all()]

    for st in all_students:
        sid = st.student_id

        # Subject Attendance
        existing_att = db.query(models.SubjectAttendance).filter_by(student_id=sid).first()
        if not existing_att:
            snap = db.query(models.Snapshot).filter_by(student_id=sid).order_by(models.Snapshot.week.desc()).first()
            base_att = snap.attendance_pct if snap else 80.0
            for code in cse_subs[:5]:
                tc = 42
                jitter = random.uniform(-6.0, 6.0)
                pct = max(45.0, min(98.0, base_att + jitter))
                ac = int(round(tc * (pct / 100.0)))
                db.add(models.SubjectAttendance(student_id=sid, subject_code=code, total_classes=tc, attended_classes=ac))

        # Academic Results (Semesters 1, 2, 3, 4)
        if db.query(models.AcademicResult).filter_by(student_id=sid).count() == 0:
            latest_snap = db.query(models.Snapshot).filter_by(student_id=sid).order_by(models.Snapshot.week.desc()).first()
            cg = latest_snap.prev_gpa if latest_snap else 7.8
            for sem in [1, 2, 3, 4]:
                sem_sgpa = round(max(5.0, min(9.8, cg + random.uniform(-0.4, 0.4))), 2)
                grades = [
                    {"code": f"SUB{sem}01", "name": "Core Subject I", "credits": 4, "grade": "A", "points": 9.0},
                    {"code": f"SUB{sem}02", "name": "Core Subject II", "credits": 4, "grade": "B+", "points": 8.0},
                    {"code": f"SUB{sem}03", "name": "Mathematical Methods", "credits": 4, "grade": "A+", "points": 10.0},
                    {"code": f"SUB{sem}04", "name": "Engineering Elective", "credits": 3, "grade": "B", "points": 7.0},
                    {"code": f"SUB{sem}05", "name": "Practical Laboratory", "credits": 2, "grade": "O", "points": 10.0},
                ]
                db.add(models.AcademicResult(student_id=sid, semester=sem, sgpa=sem_sgpa, cgpa=round((cg + sem_sgpa) / 2, 2), total_credits=22, grade_details=grades))

        # Fee Record
        if not db.query(models.FeeRecord).filter_by(student_id=sid).first():
            is_paid = random.random() > 0.15
            total = 65000.0
            paid = total if is_paid else (35000.0 if random.random() > 0.5 else 0.0)
            status = "Paid" if paid >= total else ("Partial" if paid > 0 else "Pending")
            db.add(models.FeeRecord(
                student_id=sid,
                semester=st.semester,
                academic_year="2026-27",
                total_due=total,
                paid_amount=paid,
                status=status,
                last_payment_date="15 Aug 2026" if paid > 0 else "",
                receipt_no=f"REC-2026-{sid[-4:]}" if paid > 0 else ""
            ))

        # Library Record
        if not db.query(models.LibraryRecord).filter_by(student_id=sid).first():
            db.add(models.LibraryRecord(
                student_id=sid,
                book_title="Introduction to Algorithms (CLRS 4th Edition)",
                author="Cormen, Leiserson, Rivest, Stein",
                isbn="978-0262046305",
                issue_date="01 Nov 2026",
                due_date="30 Nov 2026",
                status="Issued",
                fine_amount=0.0
            ))

        # Sample Leave & Complaint for student1
        if sid in ("S2001", "S1001"):
            if not db.query(models.LeaveApplication).filter_by(student_id=sid).first():
                db.add(models.LeaveApplication(student_id=sid, start_date="05 Nov 2026", end_date="07 Nov 2026", reason="Family wedding attendance in hometown", status="Approved", reviewed_by="Dr. Meera Iyer", review_remarks="Leave approved. Please catch up with lecture notes."))
            if not db.query(models.Complaint).filter_by(student_id=sid).first():
                db.add(models.Complaint(student_id=sid, category="Infrastructure", subject="Lab 2 Projector Flickering Issue", description="Projector in Lab 2 flickers intermittently during afternoon operating systems lectures.", status="Resolved", admin_reply="HDMI cable and lamp unit replaced by campus IT team."))

        # Assignment Submissions for student1
        if sid in ("S2001", "S1001") and assign_ids:
            if not db.query(models.AssignmentSubmission).filter_by(student_id=sid).first():
                db.add(models.AssignmentSubmission(assignment_id=assign_ids[0], student_id=sid, content_url="https://github.com/student-demo/dsa-assignment-1", status="Graded", grade=92.0, feedback="Excellent algorithmic complexity analysis and clean implementation."))

    db.commit()
    print("Seeded student records for all students.")


def run(reset=False):
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    
    if db.query(models.User).count() == 0:
        demo = generate_weekly(120, seed=2026, id_start=2001)       # different seed from the training data
        clean, errs = services.validate_frame(demo.drop(columns=["at_risk_final"]))
        assert not errs, errs[:3]
        services.ingest(db, clean)
        print("students:", clean.student_id.nunique(), "rows:", len(clean))

        users = [("admin", "admin123", "System Admin", "admin", None),
                 ("teacher", "teacher123", "Dr. Meera Iyer (Mentor)", "teacher", None)]
        ids = list(clean.student_id.unique())
        users += [(f"student{i+1}", "student123", clean[clean.student_id == sid].name.iloc[0], "student", sid) for i, sid in enumerate(ids[:5])]
        for un, pw, name, role, sid in users:
            db.add(models.User(username=un, password_hash=hash_password(pw), full_name=name, role=role, student_id=sid))
        db.commit()
        res = services.run_predictions(db, notify=False)
        print("predictions:", res)
        print("\nLogins ->  admin/admin123   teacher/teacher123   student1/student123")

    seed_university_data(db)
    print("UniConnect university seeding complete!")


if __name__ == "__main__":
    run(reset="--reset" in sys.argv)
