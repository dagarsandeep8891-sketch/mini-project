# CAMPORA – Intelligent Campus Management System
### Enterprise Academic ERP & Predictive Student Analytics

Team 115 · Leader: Sandeep Kumar · Members: Vikrant Yadav, Bharat Pandey, Gauri  
Repository: https://github.com/dagarsandeep8891-sketch/mini-project.git

**CAMPORA** is an enterprise-grade university ERP and intelligent campus management system with a machine-learning early-warning engine. It unites a comprehensive **Student Portal**, an interactive **Teacher Intelligence Workspace**, a robust **Administration Central**, and a grounded **AI Campus Assistant**, backed by a rigorously evaluated Machine Learning model that predicts and prevents academic dropouts.

```
React (Vite, Navy/White Theme)  ──►  FastAPI REST API  ──►  ML Engine (Random Forest + SHAP)  ──►  SQLite
```

## Quick Start

Requirements: Python 3.10+, Node 18+.

```bash
./run.sh          # Windows: run.bat
```
Then open **http://localhost:8000** (or http://localhost:5173 during dev mode).

| Role    | Username / Password        | Key Features Accessible                                                                   |
|---------|----------------------------|-------------------------------------------------------------------------------------------|
| Student | `student1` / `student123`  | Digital ID Card with QR, Subject Attendance, SGPA/CGPA, Timetable, Assignments, Fee, Exams|
| Teacher | `teacher` / `teacher123`   | Daily Roll Call, Assignment Creator, Gradebook, Study Material Upload, Leave Approvals    |
| Admin   | `admin` / `admin123`       | University Analytics, User Management, Curriculum Registry, Fee Ledger, Notice Publisher |
| Public  | *(No login needed)*        | `/check` & `/calculator` — Individual Student At-Risk Prediction with SHAP drivers        |

---

## Portals & Core Capabilities

### 1. Student Portal (`/`)
- **Digital ID Card (`/id-card`):** Printable student ID with dynamic QR code, front/back flip, photo box, university seal, and batch information.
- **ID Scanner (`/scanner`):** Camera QR scanner + manual student ID lookup with server-side verification (`POST /api/id/verify`).
- **Subject-Wise Attendance:** Course-by-course breakdown with attended/total classes, percentages, and minimum 75% warning indicator.
- **Academic Results:** Semester-wise SGPA and CGPA grade sheets, credit points, and grade conversions.
- **Timetable:** Interactive weekly grid with timing, course code, room numbers, and faculty details.
- **Assignments:** Real-time assignment tracker, submission portal with link/file upload, grades and instructor feedback.
- **Tuition & Fees:** Full breakdown, simulated instant payment gateway, and downloadable official fee receipts.
- **Examinations:** Datesheet schedule and printable official Hall Ticket / Admit Card.
- **Leaves & Grievances:** Formal leave applications submitted to faculty mentors and administrative grievance tracking.
- **Placements & Library:** Campus recruitment drives with automated CGPA eligibility checks and library borrowing records.

### 2. Teacher Portal (`/` or `/teacher-portal`)
- **Assigned Courses:** Overview of supervised sections, student rosters, and course credits.
- **Daily Roll Call:** Interactive student roll-call table with Present/Absent/Late status and one-click bulk marking.
- **Assignments & Grading:** Create assignments with deadlines and max marks; review student submissions and record grades.
- **Course Material Upload:** Share lecture notes, syllabus sheets, and presentation slides.
- **Leave Application Approvals:** Review and approve/reject student leave requests with mentor remarks.
- **At-Risk Radar:** Live early-warning radar identifying students flagged by the ML model with top SHAP drivers.

### 3. Administrator Console (`/admin`)
- **University Analytics:** Total enrollment, faculty counts, fee collection percentages, and department risk distributions.
- **Account Management:** User management (Admin / Teacher / Student) with role assignments and password resets.
- **Curriculum & Courses:** Manage academic courses, departments, semesters, credits, and faculty assignments.
- **Fee Ledger:** University-wide financial ledger with search and status tracking.
- **Notice Board Publisher:** Post university-wide official announcements with category and audience filters.
- **Grievance Resolution Desk:** Administrative desk to investigate and resolve student grievance tickets.
- **Audit Log:** Complete security audit trail of logins, uploads, predictions, and administrative actions.

### 4. AI University Assistant
- Slide-out assistant drawer available across all portals.
- Grounded in real-time portal database records: answers questions on attendance, daily timetables, assignment deadlines, fee receipts, exam dates, and academic risk recommendations.

### 5. Preserved ML Early Intervention Pipeline
- **Evaluated Model:** Random Forest classifier with Probability Calibration ($Brier = 0.113$) and Dynamic Threshold ($0.37$).
- **Metrics on Unseen Test Data:** Recall $89.4\%$, Precision $60.9\%$, F1 $72.5\%$, ROC-AUC $0.913$, Accuracy $81.2\%$.
- **Model Diagnostics:** Available under `/model` with 5-fold cross-validation dispersion, ROC curve, confusion matrix, and feature importances.
- **Stateless Prediction:** Public prediction endpoint at `POST /api/predict/individual`.


### Manual / development mode
```bash
pip install -r requirements.txt
cd backend
python -m ml.train                 # trains + saves model (≈20 s)
python seed.py --reset             # demo data: 120 students × 8 weeks
python -m uvicorn app.main:app --reload --port 8000

cd ../frontend                     # second terminal
npm install
npm run dev                        # http://localhost:5173 (proxies /api to :8000)
```
Tests: `cd backend && pytest -q`

## What is inside
```
backend/
  app/main.py        REST API (auth, summary, students, upload, predict, interventions, alerts, admin)
  app/services.py    CSV validation, ingest, scoring, alert creation, optional e-mail
  app/predictor.py   loads model, risk bands, SHAP explanations
  app/models.py      SQLAlchemy tables      app/security.py   PBKDF2 hashing, JWT, roles
  ml/data_gen.py     simulated weekly student data   ml/features.py   features + trends
  ml/train.py        trains Logistic Regression / Random Forest / XGBoost, picks best, saves metrics
  seed.py            demo users and data     tests/            9 API tests
frontend/src/pages/  Login · Dashboard · Students · StudentDetail · Upload · Interventions · ModelPage · Admin
```

## How the prediction works
1. **Features (11):** attendance, internal marks, assignment completion, quiz average, LMS logins/week, late
   submissions, previous GPA, backlogs, study hours, plus *attendance trend* and *marks trend* (change over 3 weeks).
2. **Model:** trained on weeks 4–8 snapshots, split **by student** (no leakage). Logistic Regression, Random Forest and
   XGBoost are compared; the best tree model is kept so SHAP can explain it.
3. **Risk bands:** Low < 35%, Moderate 35–65%, High ≥ 65%. A student is *flagged* at Moderate or above.
4. **Explainability:** every Moderate/High student gets their top 3 risk drivers with a suggested action.
5. **Alerts:** raised when a student newly turns High. Set `SMTP_HOST`, `ALERT_TO` (and optionally `SMTP_PORT`,
   `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`) to also send e-mail.

## Important: about the data
Real student records are private, so the model is trained on **simulated** data (`ml/data_gen.py`) whose patterns follow
published student-performance research. The numbers on the *Model* page therefore show that the pipeline works, not
how accurate it is on your college. To use real data: export anonymised weekly records with the columns in
`/api/template.csv` (including a final `at_risk_final` 0/1 label), call `ml.train.main(df=your_dataframe)`, and
check the fairness-by-branch chart before relying on the output.

## Upload format
Download the template from the *Upload data* page. One row per student per week; columns: `student_id, name, branch,
semester, week, attendance_pct, internal_marks, assignment_completion, quiz_avg, lms_logins, late_submissions,
prev_gpa, backlogs, study_hours`. Bad rows are reported by row number; good rows are still saved.

## Synopsis targets vs. current results (simulated data)
| Objective | Target | Result |
|---|---|---|
| Recall on at-risk class | ≥ 80% | ≈ 87–89% |
| Accuracy | ≥ 75% | ≈ 80% |
| Prediction time, class of 60 | ≤ 10 s | < 1 s |
| Top-3 drivers for flagged students | 100% | Yes |
