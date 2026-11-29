import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle, Info, Sparkles, History, Trash2, ArrowRight, BookOpen, Clock, Activity } from "lucide-react";
import { api, session } from "../api";
import { Card, PageHead, pct } from "../components/ui";

const LOCAL_STORAGE_KEY = "student_risk_calculator_history";

const INITIAL_FORM = {
  attendance_pct: "78",
  internal_marks: "62",
  assignment_completion: "80",
  quiz_avg: "65",
  lms_logins: "6",
  late_submissions: "1",
  prev_gpa: "7.2",
  backlogs: "0",
  study_hours: "2.5",
  attendance_trend: "0",
  marks_trend: "0",
};

export default function RiskCalculator() {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [serverError, setServerError] = useState("");
  const [saveToHistory, setSaveToHistory] = useState(true);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  const user = session.get();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "[]");
      setHistory(saved);
    } catch {
      setHistory([]);
    }
  }, []);

  const validate = () => {
    const errs = {};
    const n = (k) => parseFloat(formData[k]);
    const i = (k) => parseInt(formData[k], 10);

    if (isNaN(n("attendance_pct")) || n("attendance_pct") < 0 || n("attendance_pct") > 100)
      errs.attendance_pct = "Enter attendance between 0 and 100%";
    if (isNaN(n("internal_marks")) || n("internal_marks") < 0 || n("internal_marks") > 100)
      errs.internal_marks = "Enter internal marks between 0 and 100%";
    if (isNaN(n("assignment_completion")) || n("assignment_completion") < 0 || n("assignment_completion") > 100)
      errs.assignment_completion = "Enter assignment completion between 0 and 100%";
    if (isNaN(n("quiz_avg")) || n("quiz_avg") < 0 || n("quiz_avg") > 100)
      errs.quiz_avg = "Enter quiz average between 0 and 100%";
    if (isNaN(n("lms_logins")) || n("lms_logins") < 0 || n("lms_logins") > 60)
      errs.lms_logins = "LMS logins must be between 0 and 60/week";
    if (isNaN(i("late_submissions")) || i("late_submissions") < 0 || i("late_submissions") > 50)
      errs.late_submissions = "Late submissions must be between 0 and 50";
    if (isNaN(n("prev_gpa")) || n("prev_gpa") < 0 || n("prev_gpa") > 10)
      errs.prev_gpa = "GPA must be between 0.0 and 10.0";
    if (isNaN(i("backlogs")) || i("backlogs") < 0 || i("backlogs") > 20)
      errs.backlogs = "Backlogs must be between 0 and 20";
    if (isNaN(n("study_hours")) || n("study_hours") < 0 || n("study_hours") > 16)
      errs.study_hours = "Study hours must be between 0 and 16 hours/day";
    if (isNaN(n("attendance_trend")) || n("attendance_trend") < -100 || n("attendance_trend") > 100)
      errs.attendance_trend = "Attendance trend must be between -100 and +100";
    if (isNaN(n("marks_trend")) || n("marks_trend") < -100 || n("marks_trend") > 100)
      errs.marks_trend = "Marks trend must be between -100 and +100";

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setServerError("");
    try {
      const payload = {
        attendance_pct: parseFloat(formData.attendance_pct),
        internal_marks: parseFloat(formData.internal_marks),
        assignment_completion: parseFloat(formData.assignment_completion),
        quiz_avg: parseFloat(formData.quiz_avg),
        lms_logins: parseFloat(formData.lms_logins),
        late_submissions: parseInt(formData.late_submissions, 10),
        prev_gpa: parseFloat(formData.prev_gpa),
        backlogs: parseInt(formData.backlogs, 10),
        study_hours: parseFloat(formData.study_hours),
        attendance_trend: parseFloat(formData.attendance_trend || 0),
        marks_trend: parseFloat(formData.marks_trend || 0),
      };

      const res = await api.predictIndividual(payload);
      setResult(res);

      if (saveToHistory) {
        const item = {
          id: Date.now(),
          timestamp: new Date().toLocaleString(),
          score: res.risk_score,
          level: res.level,
          attendance: payload.attendance_pct,
          marks: payload.internal_marks,
          gpa: payload.prev_gpa,
        };
        const updated = [item, ...history].slice(0, 10);
        setHistory(updated);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch (err) {
      setServerError(err.message || "Failed to calculate prediction.");
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setHistory([]);
  };

  const getTone = (level) => {
    if (level === "High") return "var(--high)";
    if (level === "Moderate") return "var(--mod)";
    return "var(--low)";
  };

  return (
    <div className="calculator-container" style={{ maxWidth: 1100, margin: "0 auto", padding: "16px 8px 48px" }}>
      <PageHead
        title="Student Academic Risk Self-Assessment"
        subtitle="Independent self-check powered by the academic early-warning model"
      >
        {!user ? (
          <Link to="/login" className="btn">
            Staff / Student Login <ArrowRight size={15} />
          </Link>
        ) : (
          <Link to="/" className="btn">
            Back to Dashboard
          </Link>
        )}
      </PageHead>

      <div className="note" style={{ marginBottom: 20 }}>
        <Info size={19} />
        <p>
          <b>Educational Estimate Notice:</b> This tool uses an ML model (Random Forest / XGBoost) trained on simulated
          academic progress patterns. It provides an early self-reflection estimate and study recommendations. It does <b>not</b> store
          personal identity data on any server, and is not a guaranteed determination of your actual grades.
        </p>
      </div>

      <div className="grid g-3-2">
        {/* Form Card */}
        <Card title="Enter Your Current Academic Details" subtitle="Input your numbers for this semester (no account needed)">
          <form onSubmit={handleSubmit} noValidate>
            <div className="stack" style={{ gap: 16 }}>
              {/* Category 1: Marks & Attendance */}
              <div style={{ background: "#F8FAFC", padding: "14px 16px", borderRadius: 10, border: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, fontWeight: 700, color: "var(--brand)" }}>
                  <BookOpen size={16} /> Coursework & Attendance
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label htmlFor="att">Attendance (%)</label>
                    <input
                      id="att"
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={formData.attendance_pct}
                      onChange={(e) => handleChange("attendance_pct", e.target.value)}
                    />
                    {errors.attendance_pct && <small style={{ color: "var(--high)" }}>{errors.attendance_pct}</small>}
                  </div>
                  <div>
                    <label htmlFor="marks">Internal Test Marks (%)</label>
                    <input
                      id="marks"
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={formData.internal_marks}
                      onChange={(e) => handleChange("internal_marks", e.target.value)}
                    />
                    {errors.internal_marks && <small style={{ color: "var(--high)" }}>{errors.internal_marks}</small>}
                  </div>
                  <div>
                    <label htmlFor="assign">Assignments Done (%)</label>
                    <input
                      id="assign"
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={formData.assignment_completion}
                      onChange={(e) => handleChange("assignment_completion", e.target.value)}
                    />
                    {errors.assignment_completion && <small style={{ color: "var(--high)" }}>{errors.assignment_completion}</small>}
                  </div>
                  <div>
                    <label htmlFor="quiz">Quiz Average (%)</label>
                    <input
                      id="quiz"
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={formData.quiz_avg}
                      onChange={(e) => handleChange("quiz_avg", e.target.value)}
                    />
                    {errors.quiz_avg && <small style={{ color: "var(--high)" }}>{errors.quiz_avg}</small>}
                  </div>
                </div>
              </div>

              {/* Category 2: Study Habits & LMS */}
              <div style={{ background: "#F8FAFC", padding: "14px 16px", borderRadius: 10, border: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, fontWeight: 700, color: "var(--brand)" }}>
                  <Clock size={16} /> Habits & LMS Engagement
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                  <div>
                    <label htmlFor="study">Daily Study (hours)</label>
                    <input
                      id="study"
                      type="number"
                      step="0.5"
                      min="0"
                      max="16"
                      value={formData.study_hours}
                      onChange={(e) => handleChange("study_hours", e.target.value)}
                    />
                    {errors.study_hours && <small style={{ color: "var(--high)" }}>{errors.study_hours}</small>}
                  </div>
                  <div>
                    <label htmlFor="lms">LMS Logins / Week</label>
                    <input
                      id="lms"
                      type="number"
                      step="0.5"
                      min="0"
                      max="60"
                      value={formData.lms_logins}
                      onChange={(e) => handleChange("lms_logins", e.target.value)}
                    />
                    {errors.lms_logins && <small style={{ color: "var(--high)" }}>{errors.lms_logins}</small>}
                  </div>
                  <div>
                    <label htmlFor="late">Late Submissions</label>
                    <input
                      id="late"
                      type="number"
                      min="0"
                      max="50"
                      value={formData.late_submissions}
                      onChange={(e) => handleChange("late_submissions", e.target.value)}
                    />
                    {errors.late_submissions && <small style={{ color: "var(--high)" }}>{errors.late_submissions}</small>}
                  </div>
                </div>
              </div>

              {/* Category 3: Academic Background & Recent Trend */}
              <div style={{ background: "#F8FAFC", padding: "14px 16px", borderRadius: 10, border: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, fontWeight: 700, color: "var(--brand)" }}>
                  <Activity size={16} /> Background & Recent Trajectory
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label htmlFor="gpa">Previous GPA (0–10 scale)</label>
                    <input
                      id="gpa"
                      type="number"
                      step="0.05"
                      min="0"
                      max="10"
                      value={formData.prev_gpa}
                      onChange={(e) => handleChange("prev_gpa", e.target.value)}
                    />
                    {errors.prev_gpa && <small style={{ color: "var(--high)" }}>{errors.prev_gpa}</small>}
                  </div>
                  <div>
                    <label htmlFor="backlogs">Active Backlogs</label>
                    <input
                      id="backlogs"
                      type="number"
                      min="0"
                      max="20"
                      value={formData.backlogs}
                      onChange={(e) => handleChange("backlogs", e.target.value)}
                    />
                    {errors.backlogs && <small style={{ color: "var(--high)" }}>{errors.backlogs}</small>}
                  </div>
                  <div>
                    <label htmlFor="att_trend">Attendance Trend (+/- % vs last month)</label>
                    <input
                      id="att_trend"
                      type="number"
                      step="1"
                      min="-100"
                      max="100"
                      value={formData.attendance_trend}
                      onChange={(e) => handleChange("attendance_trend", e.target.value)}
                    />
                    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                      <button type="button" className="chip" onClick={() => handleChange("attendance_trend", "0")}>Stable (0)</button>
                      <button type="button" className="chip" onClick={() => handleChange("attendance_trend", "5")}>+5%</button>
                      <button type="button" className="chip" onClick={() => handleChange("attendance_trend", "-8")}>-8%</button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="marks_trend">Marks Trend (+/- % vs last month)</label>
                    <input
                      id="marks_trend"
                      type="number"
                      step="1"
                      min="-100"
                      max="100"
                      value={formData.marks_trend}
                      onChange={(e) => handleChange("marks_trend", e.target.value)}
                    />
                    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                      <button type="button" className="chip" onClick={() => handleChange("marks_trend", "0")}>Stable (0)</button>
                      <button type="button" className="chip" onClick={() => handleChange("marks_trend", "5")}>+5%</button>
                      <button type="button" className="chip" onClick={() => handleChange("marks_trend", "-8")}>-8%</button>
                    </div>
                  </div>
                </div>
              </div>

              {serverError && <div className="form-error">{serverError}</div>}

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={saveToHistory}
                    onChange={(e) => setSaveToHistory(e.target.checked)}
                    style={{ width: "auto", margin: 0 }}
                  />
                  Save assessment privately to browser history (on this device only)
                </label>
              </div>

              <button type="submit" className="btn primary wide" disabled={loading} style={{ margin: "8px 0 0" }}>
                {loading ? "Evaluating Model Prediction…" : "Assess My Academic Risk"}
              </button>
            </div>
          </form>
        </Card>

        {/* Right Column: Prediction Result & History */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {result ? (
            <Card
              title="Assessment Result"
              subtitle={`Model: ${result.model_name} · Threshold: ≥${Math.round(result.threshold * 100)}%`}
            >
              <div style={{ textAlign: "center", padding: "12px 0 18px", borderBottom: "1px solid var(--line)" }}>
                <div style={{ display: "inline-block", marginBottom: 8 }}>
                  <span
                    className={`badge badge-${result.level.toLowerCase()}`}
                    style={{ fontSize: 15, padding: "5px 14px" }}
                  >
                    <i /> {result.level} Risk
                  </span>
                </div>
                <div style={{ fontSize: 36, fontWeight: 800, color: getTone(result.level), letterSpacing: "-0.02em" }}>
                  {result.risk_percentage}%
                </div>
                <p className="muted" style={{ fontSize: 13, maxWidth: 320, margin: "6px auto 0" }}>
                  {result.level === "High"
                    ? "Critical risk level detected. Urgent intervention or academic support recommended."
                    : result.level === "Moderate"
                    ? "Moderate risk flag. Recommended checkpoints to prevent sliding further."
                    : "Low risk. Current academic habits and indicators are on a steady trajectory."}
                </p>
              </div>

              {/* SHAP Explanation and Recommendations */}
              <div style={{ marginTop: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
                  <Sparkles size={16} color="var(--brand)" /> Personalized Improvement Recommendations
                </div>
                <ul className="drivers">
                  {result.drivers.map((d, idx) => (
                    <li key={idx}>
                      <div className="d-top">
                        <b>{d.label}</b>
                        <span className="d-val">
                          {d.value} <small className="muted">(class avg: {d.typical})</small>
                        </span>
                      </div>
                      <p style={{ marginTop: 6, fontSize: 13.5 }}>
                        <ArrowRight size={14} style={{ color: "var(--brand)", flex: "none", marginTop: 2 }} />
                        {d.action}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ marginTop: 18, padding: "10px 12px", background: "#F1F5F9", borderRadius: 8, fontSize: 12, color: "var(--muted)" }}>
                <b>Educational Disclaimer:</b> {result.disclaimer}
              </div>
            </Card>
          ) : (
            <Card title="How Prediction Works" subtitle="Transparent machine learning explainability">
              <div style={{ display: "grid", gap: 14, fontSize: 14, color: "#3B4757" }}>
                <p>
                  1. <b>Trained ML Ensemble:</b> Your inputs are processed through the trained Random Forest / XGBoost model,
                  which scores student risk based on historical academic trajectory patterns.
                </p>
                <p>
                  2. <b>SHAP Explainability:</b> The engine computes tree feature contributions to highlight the top 3 drivers influencing
                  your score.
                </p>
                <p>
                  3. <b>Targeted Guidance:</b> For every flagged risk driver, actionable study and mentoring advice is provided.
                </p>
                <p style={{ color: "var(--muted)", fontSize: 13, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                  Enter your details on the left and click <b>Assess My Academic Risk</b> to calculate your score.
                </p>
              </div>
            </Card>
          )}

          {/* Local History Section */}
          <Card
            title="Local History"
            subtitle="Previous checks on this device"
            action={
              history.length > 0 && (
                <button type="button" className="link" onClick={clearHistory} title="Clear history" style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--high)" }}>
                  <Trash2 size={13} /> Clear
                </button>
              )
            }
          >
            {history.length === 0 ? (
              <small className="muted">No assessments saved yet on this device.</small>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {history.slice(0, 4).map((h) => (
                  <div
                    key={h.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 10px",
                      background: "#F8FAFC",
                      borderRadius: 8,
                      border: "1px solid var(--line)",
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <b>{Math.round(h.score * 100)}% Risk ({h.level})</b>
                      <small className="muted">{h.timestamp}</small>
                    </div>
                    <span className={`badge badge-${h.level.toLowerCase()}`} style={{ fontSize: 11 }}>
                      {h.level}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
