import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  GraduationCap,
  Calendar,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Printer,
  Download,
  Building,
  HelpCircle,
  Briefcase,
  Layers,
  ChevronRight,
  ExternalLink,
  Plus,
  QrCode,
  ShieldCheck,
  TrendingUp,
  Sparkles,
  Info
} from "lucide-react";
import { api, session } from "../api";
import { useLoad, useToast } from "../components/ui";
import DigitalIdCard from "../components/DigitalIdCard";

export default function StudentPortal({ selfId }) {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "overview";
  const [activeTab, setActiveTab] = useState(initialTab);

  // Modals
  const [idModalOpen, setIdModalOpen] = useState(false);
  const [admitModalOpen, setAdmitModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [selectedAssign, setSelectedAssign] = useState(null);
  const [submissionUrl, setSubmissionUrl] = useState("");

  // Forms
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [compCat, setCompCat] = useState("Academic");
  const [compSubj, setCompSubj] = useState("");
  const [compDesc, setCompDesc] = useState("");

  const s = session.get();
  const effectiveId = selfId || s?.student_id;

  const data = useLoad(() => api.studentDashboard(effectiveId), [effectiveId]);

  // Synchronize URL search params with active tab
  useEffect(() => {
    const t = searchParams.get("tab");
    if (t && t !== activeTab) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const switchTab = (newTab) => {
    setActiveTab(newTab);
    setSearchParams(newTab === "overview" ? {} : { tab: newTab });
  };

  // Determine greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : (hour < 17 ? "Good afternoon" : "Good evening");

  if (data.loading) {
    return (
      <div className="loading" style={{ minHeight: "50vh", flexDirection: "column" }}>
        <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
        <b style={{ marginTop: 14, fontSize: 16 }}>Connecting to CAMPORA Registry...</b>
        <span className="muted small">Loading student academic records and trajectory metrics</span>
      </div>
    );
  }

  if (data.error) {
    return (
      <div className="errorbox" style={{ maxWidth: 600, margin: "40px auto", padding: 28 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
          <AlertTriangle size={24} color="var(--high)" style={{ flex: "none" }} />
          <div>
            <h3 style={{ margin: 0, fontSize: 18 }}>Error Loading Student Records</h3>
            <p style={{ margin: "8px 0 14px", color: "var(--ink-secondary)", fontSize: 14 }}>
              {data.error}
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn primary" onClick={data.reload}>
                Retry Connection
              </button>
              <Link to="/calculator" className="btn">
                Run At-Risk Self-Check
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const d = data.data;
  const p = d.profile;
  const att = d.attendance;
  const aca = d.academics;
  const fee = d.fee;
  const risk = d.risk;

  // Actions
  const handleApplyLeave = async (e) => {
    e.preventDefault();
    if (!leaveStart || !leaveEnd || !leaveReason) return;
    try {
      await api.applyLeave({ start_date: leaveStart, end_date: leaveEnd, reason: leaveReason });
      toast.show("Leave application submitted to your mentor.", "ok");
      setLeaveStart(""); setLeaveEnd(""); setLeaveReason("");
      data.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    if (!compSubj || !compDesc) return;
    try {
      await api.submitComplaint({ category: compCat, subject: compSubj, description: compDesc });
      toast.show("Grievance ticket created.", "ok");
      setCompSubj(""); setCompDesc("");
      data.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handlePayFee = async () => {
    try {
      const res = await api.payFee({ amount: fee.total_due - fee.paid_amount, payment_method: "Online UPI/Card" });
      toast.show(`Payment of ₹${fee.total_due - fee.paid_amount} successful! Receipt: ${res.receipt_no}`, "ok");
      setPayModalOpen(false);
      data.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!selectedAssign || !submissionUrl) return;
    try {
      await api.submitAssignment(selectedAssign.id, { content_url: submissionUrl });
      toast.show("Assignment submitted successfully!", "ok");
      setSubmitModalOpen(false);
      setSubmissionUrl("");
      data.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  // SVG Attendance Ring helper
  const r = 44, circ = 2 * Math.PI * r;
  const attRatio = Math.min(100, Math.max(0, att.overall_pct)) / 100;

  return (
    <div>
      {/* =========================================================================
          HERO BANNER: Welcome Section & Profile Summary with Visual Depth
         ========================================================================= */}
      <div
        className="card"
        style={{
          background: "linear-gradient(135deg, #0A1C33 0%, #0F2744 45%, #1B365D 85%, #2E5B88 100%)",
          color: "#fff",
          border: 0,
          borderRadius: "var(--radius-lg)",
          padding: "26px 30px",
          position: "relative",
          overflow: "hidden",
          boxShadow: "0 14px 35px -8px rgba(15, 39, 68, 0.35)",
        }}
      >
        {/* Subtle decorative glow circles */}
        <div style={{ position: "absolute", right: -40, top: -40, width: 220, height: 220, borderRadius: "50%", background: "radial-gradient(circle, rgba(56, 189, 248, 0.15) 0%, transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", right: 260, bottom: -60, width: 180, height: 180, borderRadius: "50%", background: "radial-gradient(circle, rgba(217, 119, 6, 0.12) 0%, transparent 70%)", pointerEvents: "none" }} />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 18, position: "relative", zIndex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: "50%",
                background: "linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 100%)",
                border: "2px solid rgba(255,255,255,0.35)",
                display: "grid",
                placeItems: "center",
                fontSize: 26,
                fontWeight: 800,
                color: "#fff",
                boxShadow: "0 6px 16px rgba(0,0,0,0.2)",
              }}
            >
              {p.name ? p.name[0] : "S"}
            </div>

            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.08em", color: "#93C5FD", fontWeight: 700 }}>
                  {greeting}
                </span>
                <span className="tag" style={{ background: "rgba(255,255,255,0.18)", color: "#fff", fontSize: 11, fontWeight: 700 }}>
                  {p.student_id}
                </span>
                <span className="tag" style={{ background: "rgba(22, 163, 74, 0.25)", color: "#86EFAC", border: "1px solid rgba(134, 239, 172, 0.4)", fontSize: 11 }}>
                  Active Enrolled
                </span>
              </div>

              <h1 style={{ fontSize: 28, fontWeight: 800, margin: "4px 0 6px", letterSpacing: "-0.02em" }}>
                {p.name}
              </h1>

              <div style={{ display: "flex", gap: 14, fontSize: 13, opacity: 0.9, flexWrap: "wrap" }}>
                <span><strong>Branch:</strong> {p.branch} Engineering</span>
                <span>•</span>
                <span><strong>Semester:</strong> Sem {p.semester}</span>
                <span>•</span>
                <span><strong>Academic Session:</strong> 2026–2027</span>
                <span>•</span>
                <span><strong>Mentor:</strong> {p.mentor}</span>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link
              to="/id-card"
              className="btn"
              style={{ background: "rgba(255,255,255,0.15)", color: "#fff", borderColor: "rgba(255,255,255,0.25)", backdropFilter: "blur(4px)" }}
            >
              <QrCode size={16} /> Digital ID Card
            </Link>
            <Link
              to="/scanner"
              className="btn"
              style={{ background: "rgba(255,255,255,0.15)", color: "#fff", borderColor: "rgba(255,255,255,0.25)", backdropFilter: "blur(4px)" }}
            >
              <ShieldCheck size={16} /> ID Scanner
            </Link>
            <button className="btn gold" onClick={() => setAdmitModalOpen(true)}>
              <Printer size={16} /> Exam Admit Card
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          TAB BAR: Navigation across Academic Desk & Student Services
         ========================================================================= */}
      <div className="tabs-bar">
        {[
          { id: "overview", label: "Academic Overview", icon: Layers },
          { id: "attendance", label: "Subject Attendance", icon: ClipboardCheck, badge: `${att.overall_pct}%` },
          { id: "results", label: "Academic Results", icon: BookOpen, badge: `CGPA ${aca.cgpa.toFixed(2)}` },
          { id: "timetable", label: "Class Timetable", icon: Calendar },
          { id: "assignments", label: "Assignments", icon: FileText, badge: d.assignments.filter(a => !a.submitted).length },
          { id: "fees", label: "Fee Ledger", icon: CreditCard },
          { id: "materials", label: "Study Materials", icon: Download },
          { id: "leaves", label: "Leaves & Grievance", icon: HelpCircle },
          { id: "placements", label: "Placements & Library", icon: Briefcase },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              className={`tab-nav ${activeTab === t.id ? "active" : ""}`}
              onClick={() => switchTab(t.id)}
            >
              <Icon size={16} />
              {t.label}
              {t.badge !== undefined && <span className="tab-badge">{t.badge}</span>}
            </button>
          );
        })}
      </div>

      {/* =========================================================================
          TAB 1: ACADEMIC OVERVIEW DASHBOARD
         ========================================================================= */}
      {activeTab === "overview" && (
        <div>
          {/* Top 4 Hero KPIs with Rich Visuals */}
          <div className="kpis">
            {/* 1. Attendance KPI with Ring */}
            <div className="kpi" style={{ "--tone": att.overall_pct >= 75 ? "var(--low)" : "var(--high)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <span>Cumulative Attendance</span>
                <b>{att.overall_pct}%</b>
                <small className="muted">{att.attended_classes} of {att.total_classes} attended</small>
                <div style={{ marginTop: 6 }}>
                  <span className={`tag ${att.overall_pct >= 75 ? "badge-low" : "badge-high"}`} style={{ fontSize: 11 }}>
                    {att.overall_pct >= 75 ? "Exam Eligible" : "Shortage Warning"}
                  </span>
                </div>
              </div>
              <div style={{ width: 56, height: 56, flex: "none", position: "relative" }}>
                <svg viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)", width: "100%", height: "100%" }}>
                  <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-alt)" strokeWidth="10" />
                  <circle
                    cx="50" cy="50" r={r} fill="none"
                    stroke={att.overall_pct >= 75 ? "var(--low)" : "var(--high)"}
                    strokeWidth="10"
                    strokeDasharray={`${circ * attRatio} ${circ}`}
                    strokeLinecap="round"
                  />
                </svg>
                <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700 }}>
                  {Math.round(att.overall_pct)}%
                </div>
              </div>
            </div>

            {/* 2. CGPA & Academic Standing */}
            <div className="kpi" style={{ "--tone": "var(--brand)" }}>
              <span>Cumulative CGPA</span>
              <b style={{ color: "var(--brand)" }}>{aca.cgpa.toFixed(2)}</b>
              <small className="muted">Latest Term SGPA: <strong>{aca.sgpa.toFixed(2)}</strong></small>
              <div style={{ marginTop: 6 }}>
                <span className="tag" style={{ fontSize: 11, background: "var(--brand-soft)", color: "var(--brand)" }}>
                  {aca.backlogs === 0 ? "Zero Backlogs" : `${aca.backlogs} Backlog Active`}
                </span>
              </div>
            </div>

            {/* 3. Pending Coursework */}
            <div className="kpi" style={{ "--tone": d.assignments.filter(a => !a.submitted).length > 0 ? "var(--mod)" : "var(--low)" }}>
              <span>Active Coursework</span>
              <b style={{ color: "var(--mod)" }}>
                {d.assignments.filter(a => !a.submitted).length}
              </b>
              <small className="muted">{d.assignments.length} total assignments posted</small>
              <div style={{ marginTop: 6 }}>
                <button className="link" onClick={() => switchTab("assignments")} style={{ fontSize: 11.5 }}>
                  View due dates &rarr;
                </button>
              </div>
            </div>

            {/* 4. Tuition Status */}
            <div className="kpi" style={{ "--tone": fee.status === "Paid" ? "var(--low)" : "var(--high)" }}>
              <span>Tuition Fee Status</span>
              <b style={{ fontSize: 24, marginTop: 4, color: fee.status === "Paid" ? "var(--low)" : "var(--high)" }}>
                {fee.status}
              </b>
              <small className="muted">
                {fee.status === "Paid" ? `Receipt: ${fee.receipt_no}` : `Balance Due: ₹${(fee.total_due - fee.paid_amount).toLocaleString()}`}
              </small>
              <div style={{ marginTop: 6 }}>
                {fee.status !== "Paid" ? (
                  <button className="btn sm primary" onClick={() => setPayModalOpen(true)} style={{ padding: "3px 8px", fontSize: 11 }}>
                    Pay Online
                  </button>
                ) : (
                  <span className="tag badge-low" style={{ fontSize: 11 }}>Clearance Issued</span>
                )}
              </div>
            </div>

            {/* 5. Machine Learning Academic Trajectory Radar */}
            <div className="kpi" style={{ "--tone": risk?.level === "High" ? "var(--high)" : (risk?.level === "Moderate" ? "var(--mod)" : "var(--low)") }}>
              <span>AI Academic Trajectory</span>
              <b style={{ fontSize: 24, marginTop: 4, color: risk?.level === "High" ? "var(--high)" : (risk?.level === "Moderate" ? "var(--mod)" : "var(--low)") }}>
                {risk?.level || "Low"}
              </b>
              <small className="muted">
                {risk ? `${(risk.risk_score * 100).toFixed(1)}% risk score (Week ${risk.week})` : "Healthy trajectory"}
              </small>
              <div style={{ marginTop: 6 }}>
                <Link to="/calculator" className="link" style={{ fontSize: 11.5 }}>
                  Run Self-Check Simulation &rarr;
                </Link>
              </div>
            </div>
          </div>

          {/* Main 2-Column Content Layout */}
          <div className="grid g-3-2">
            <div>
              {/* Subject Attendance Breakdown */}
              <div className="card">
                <div className="card-head">
                  <div>
                    <h3>Subject Attendance Highlights</h3>
                    <p>Current course attendance registers (75% minimum criteria)</p>
                  </div>
                  <button className="link" onClick={() => switchTab("attendance")}>
                    All subjects &rarr;
                  </button>
                </div>

                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Classes</th>
                        <th>Attendance Rate</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {att.subjects.slice(0, 4).map((s) => (
                        <tr key={s.subject_code}>
                          <td>
                            <b style={{ fontFamily: "monospace" }}>{s.subject_code}</b>
                            <small>{s.subject_name}</small>
                          </td>
                          <td>{s.attended} / {s.total}</td>
                          <td>
                            <div className="riskbar">
                              <div className="riskbar-track">
                                <div
                                  style={{
                                    width: `${s.pct}%`,
                                    background: s.pct >= 75 ? "var(--low)" : (s.pct >= 65 ? "var(--mod)" : "var(--high)")
                                  }}
                                />
                              </div>
                              <span>{s.pct}%</span>
                            </div>
                          </td>
                          <td>
                            <span className={`badge badge-${s.status === "Safe" ? "low" : (s.status === "Warning" ? "moderate" : "high")}`}>
                              <i></i>{s.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Class Schedule for Today */}
              <div className="card">
                <div className="card-head">
                  <div>
                    <h3>Weekly Class Timetable</h3>
                    <p>Enrolled course sessions for {p.branch} Semester {p.semester}</p>
                  </div>
                  <button className="link" onClick={() => switchTab("timetable")}>
                    Interactive weekly grid &rarr;
                  </button>
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  {d.timetable.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px 16px",
                        background: "var(--surface-alt)",
                        borderRadius: "var(--radius-sm)",
                        borderLeft: "3px solid var(--brand)",
                      }}
                    >
                      <div>
                        <b>{t.subject_code} · {t.time}</b>
                        <small className="muted" style={{ marginTop: 2 }}>
                          {t.day} · Room {t.room} · Professor: {t.faculty}
                        </small>
                      </div>
                      <span className="tag" style={{ background: "var(--surface)", border: "1px solid var(--line)" }}>
                        Room {t.room}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Coursework Submissions */}
              <div className="card">
                <div className="card-head">
                  <div>
                    <h3>Pending Coursework & Tasks</h3>
                    <p>Assignments requiring submission before deadlines</p>
                  </div>
                  <button className="link" onClick={() => switchTab("assignments")}>
                    All assignments &rarr;
                  </button>
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  {d.assignments.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px 16px",
                        border: "1px solid var(--line)",
                        borderRadius: "var(--radius-sm)",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 3 }}>
                          <span className="tag">{a.subject_code}</span>
                          <span className="muted small"><Clock size={12} style={{ verticalAlign: "middle" }} /> Due: {a.due_date}</span>
                        </div>
                        <b>{a.title}</b>
                      </div>
                      <div>
                        {a.submitted ? (
                          <span className="badge badge-low"><CheckCircle2 size={12} /> Submitted</span>
                        ) : (
                          <button
                            className="btn sm primary"
                            onClick={() => { setSelectedAssign(a); setSubmitModalOpen(true); }}
                          >
                            Submit Work
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: AI Risk Trajectory, Notices, Exams */}
            <div>
              {/* Academic Risk Assessment Card (Grounded in Trained ML Model) */}
              <div
                className="card"
                style={{
                  borderLeft: `4px solid ${risk?.level === "High" ? "var(--high)" : (risk?.level === "Moderate" ? "var(--mod)" : "var(--low)")}`,
                  background: "var(--surface)",
                }}
              >
                <div className="card-head">
                  <div>
                    <h3>Early Warning Trajectory</h3>
                    <p>Machine Learning Early Intervention Engine</p>
                  </div>
                  <span className={`badge badge-${risk?.level === "High" ? "high" : (risk?.level === "Moderate" ? "moderate" : "low")}`}>
                    <i></i>{risk?.level || "Low"} Risk
                  </span>
                </div>

                <div style={{ padding: "12px 14px", background: "var(--surface-alt)", borderRadius: 10, marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span className="muted">Calculated Risk Score:</span>
                    <strong>{risk ? `${(risk.risk_score * 100).toFixed(1)}%` : "N/A"}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginTop: 4 }}>
                    <span className="muted">Classification Model:</span>
                    <span>Random Forest Ensemble</span>
                  </div>
                </div>

                {risk?.drivers && risk.drivers.length > 0 ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--muted)" }}>
                      Top Factors &amp; Improvement Tips (SHAP)
                    </span>
                    {risk.drivers.slice(0, 3).map((dr, idx) => (
                      <div key={idx} style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <b>{dr.label || dr.feature}</b>
                          {dr.fallback && (
                            <span
                              className="tag"
                              style={{ fontSize: 10.5 }}
                              title={dr.note || "Low-confidence secondary indicator (weak SHAP contribution)"}
                            >
                              Low-confidence indicator
                            </span>
                          )}
                        </div>
                        <div className="muted" style={{ marginTop: 4 }}>
                          {dr.tip || dr.action || dr.value}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : risk?.improvement_tips && risk.improvement_tips.length > 0 ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    {risk.improvement_tips.slice(0, 2).map((t, idx) => (
                      <div key={idx} style={{ background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}>
                        <b>{t.label}</b>: <span className="muted">{t.tip}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted small">
                    All primary academic indicators (attendance, internal tests, homework submissions) are within healthy thresholds.
                  </p>
                )}

                <div style={{ marginTop: 16 }}>
                  <Link to="/calculator" className="btn sm primary" style={{ width: "100%", justifyContent: "center" }}>
                    <Sparkles size={14} /> Open At-Risk Self-Check Tool
                  </Link>
                </div>
              </div>

              {/* Upcoming Examination Schedule */}
              <div className="card">
                <div className="card-head">
                  <div>
                    <h3>Examination Updates</h3>
                    <p>Mid-term & semester assessments</p>
                  </div>
                  <button className="link" onClick={() => setAdmitModalOpen(true)}>
                    Hall Ticket &rarr;
                  </button>
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  {d.exams.slice(0, 3).map((ex) => (
                    <div key={ex.id} style={{ padding: "10px 12px", background: "var(--surface-alt)", borderRadius: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <b>{ex.subject_code}</b>
                        <span className="tag" style={{ fontSize: 11 }}>{ex.exam_type}</span>
                      </div>
                      <small style={{ color: "var(--ink)", fontWeight: 600, display: "block", marginTop: 2 }}>
                        {ex.subject_name || ex.subject_code}
                      </small>
                      <small className="muted">
                        📅 {ex.date} · ⏰ {ex.time_slot} · 🏛️ Room {ex.room}
                      </small>
                    </div>
                  ))}
                </div>
              </div>

              {/* Latest Campus Announcements */}
              <div className="card">
                <div className="card-head">
                  <div>
                    <h3>Campus Notices</h3>
                    <p>Official university bulletins</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 12 }}>
                  {d.notices.slice(0, 4).map((n) => (
                    <div key={n.id} style={{ borderBottom: "1px solid var(--line-light)", paddingBottom: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className={`tag ${n.priority === "High" ? "badge-high" : ""}`} style={{ fontSize: 10.5 }}>
                          {n.category}
                        </span>
                        <small className="muted">{n.date}</small>
                      </div>
                      <b style={{ fontSize: 13.5, display: "block", marginTop: 4 }}>{n.title}</b>
                      <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{n.content.slice(0, 75)}...</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: SUBJECT ATTENDANCE
         ========================================================================= */}
      {activeTab === "attendance" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Subject-Wise Attendance Register</h3>
              <p>Official course attendance records. Minimum requirement is 75% for examination clearance.</p>
            </div>
            <div style={{ textAlign: "right" }}>
              <b style={{ fontSize: 20 }}>Overall: {att.overall_pct}%</b>
              <small className="muted">{att.attended_classes} of {att.total_classes} total classes</small>
            </div>
          </div>

          {att.overall_pct < 75 && (
            <div className="form-error" style={{ marginBottom: 16, display: "flex", gap: 12, alignItems: "center" }}>
              <AlertTriangle size={20} style={{ flex: "none" }} />
              <div>
                <strong>Attendance Shortage Alert:</strong> Your cumulative attendance is below 75%. Please consult your faculty mentor to prevent exam debarment.
              </div>
            </div>
          )}

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Course Code</th>
                  <th>Course Title</th>
                  <th>Credits</th>
                  <th>Faculty In-Charge</th>
                  <th>Attended</th>
                  <th>Total</th>
                  <th>Percentage</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {att.subjects.map((s) => (
                  <tr key={s.subject_code}>
                    <td><code style={{ fontSize: 13, fontWeight: 700 }}>{s.subject_code}</code></td>
                    <td><b>{s.subject_name}</b></td>
                    <td>{s.credits}</td>
                    <td>{s.faculty}</td>
                    <td>{s.attended}</td>
                    <td>{s.total}</td>
                    <td>
                      <div className="riskbar">
                        <div className="riskbar-track">
                          <div
                            style={{
                              width: `${s.pct}%`,
                              background: s.pct >= 75 ? "var(--low)" : (s.pct >= 65 ? "var(--mod)" : "var(--high)")
                            }}
                          />
                        </div>
                        <span>{s.pct}%</span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${s.status === "Safe" ? "low" : (s.status === "Warning" ? "moderate" : "high")}`}>
                        <i></i>{s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 3: ACADEMIC RESULTS
         ========================================================================= */}
      {activeTab === "results" && (
        <div>
          <div className="grid g-3" style={{ marginBottom: 20 }}>
            <div className="card" style={{ textAlign: "center" }}>
              <span className="muted small">Cumulative GPA (CGPA)</span>
              <b style={{ fontSize: 36, color: "var(--brand)" }}>{aca.cgpa.toFixed(2)}</b>
              <small>Across completed semesters</small>
            </div>
            <div className="card" style={{ textAlign: "center" }}>
              <span className="muted small">Latest Term (SGPA)</span>
              <b style={{ fontSize: 36, color: "var(--low)" }}>{aca.sgpa.toFixed(2)}</b>
              <small>Semester {p.semester - 1}</small>
            </div>
            <div className="card" style={{ textAlign: "center" }}>
              <span className="muted small">Active Backlogs</span>
              <b style={{ fontSize: 36, color: aca.backlogs > 0 ? "var(--high)" : "var(--low)" }}>{aca.backlogs}</b>
              <small>{aca.backlogs === 0 ? "Clear academic record" : "Backlog examinations pending"}</small>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h3>Semester Grade Records</h3>
                <p>Validated credit sheets from the Examination Controller</p>
              </div>
            </div>

            {aca.history && aca.history.length > 0 ? (
              <div style={{ display: "grid", gap: 16 }}>
                {aca.history.map((h) => (
                  <div key={h.semester} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "18px 22px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                      <h4 style={{ fontSize: 16 }}>Semester {h.semester}</h4>
                      <div style={{ display: "flex", gap: 16 }}>
                        <span>SGPA: <strong>{h.sgpa}</strong></span>
                        <span>Credits Earned: <strong>{h.total_credits}</strong></span>
                      </div>
                    </div>

                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Course</th>
                            <th>Title</th>
                            <th>Credits</th>
                            <th>Grade Awarded</th>
                            <th>Grade Points</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(h.grade_details || []).map((g, idx) => (
                            <tr key={idx}>
                              <td><code>{g.code}</code></td>
                              <td>{g.name}</td>
                              <td>{g.credits}</td>
                              <td><span className="tag">Grade {g.grade}</span></td>
                              <td><strong>{g.points}</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ padding: 24, textAlign: "center" }}>No prior semester transcripts recorded.</p>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 4: TIMETABLE
         ========================================================================= */}
      {activeTab === "timetable" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Weekly Academic Timetable</h3>
              <p>{p.branch} Engineering · Semester {p.semester} · Academic Year 2026–27</p>
            </div>
          </div>

          <div className="timetable-grid">
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((day) => {
              const dayClasses = d.timetable.filter((t) => t.day.toLowerCase() === day.toLowerCase());
              return (
                <div key={day} className="tt-day-col">
                  <div className="tt-day-header">{day}</div>
                  {dayClasses.length > 0 ? (
                    dayClasses.map((c) => (
                      <div key={c.id} className="tt-card">
                        <b>{c.subject_code}</b>
                        <span className="muted" style={{ display: "block" }}>{c.time}</span>
                        <small>Room {c.room} · {c.faculty.split(" ")[0]}</small>
                      </div>
                    ))
                  ) : (
                    <p className="muted small" style={{ textAlign: "center", marginTop: 24 }}>No classes</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 5: ASSIGNMENTS
         ========================================================================= */}
      {activeTab === "assignments" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Coursework & Continuous Evaluation</h3>
              <p>Track homework assignments, lab assessments, and instructor grading</p>
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Assignment Title</th>
                  <th>Due Date</th>
                  <th>Max Marks</th>
                  <th>Submission Status</th>
                  <th>Marks & Feedback</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {d.assignments.map((a) => (
                  <tr key={a.id}>
                    <td><code>{a.subject_code}</code></td>
                    <td>
                      <b>{a.title}</b>
                      <small className="muted">{a.description}</small>
                    </td>
                    <td><span className="chg flat"><Clock size={13} /> {a.due_date}</span></td>
                    <td>{a.max_marks}</td>
                    <td>
                      <span className={`badge badge-${a.submission_status === "Graded" ? "low" : (a.submitted ? "moderate" : "high")}`}>
                        <i></i>{a.submission_status}
                      </span>
                    </td>
                    <td>
                      {a.grade !== null && a.grade !== undefined ? (
                        <div>
                          <strong>{a.grade} / {a.max_marks}</strong>
                          {a.feedback && <small className="muted" style={{ display: "block" }}>{a.feedback}</small>}
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      {a.submitted ? (
                        <span className="chg down" style={{ fontSize: 12 }}>
                          <CheckCircle2 size={14} /> Submitted
                        </span>
                      ) : (
                        <button
                          className="btn sm primary"
                          onClick={() => { setSelectedAssign(a); setSubmitModalOpen(true); }}
                        >
                          Submit Work
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 6: FEES & RECEIPTS
         ========================================================================= */}
      {activeTab === "fees" && (
        <div>
          <div className="grid g-3" style={{ marginBottom: 20 }}>
            <div className="card">
              <span className="muted small">Semester Tuition Fee</span>
              <b style={{ fontSize: 28 }}>₹{fee.total_due.toLocaleString()}</b>
              <small>Semester {fee.semester} · {fee.academic_year}</small>
            </div>
            <div className="card">
              <span className="muted small">Total Cleared</span>
              <b style={{ fontSize: 28, color: "var(--low)" }}>₹{fee.paid_amount.toLocaleString()}</b>
              <small>{fee.status === "Paid" ? "100% Cleared" : "Partial installment"}</small>
            </div>
            <div className="card">
              <span className="muted small">Outstanding Balance</span>
              <b style={{ fontSize: 28, color: fee.total_due - fee.paid_amount > 0 ? "var(--high)" : "var(--low)" }}>
                ₹{(fee.total_due - fee.paid_amount).toLocaleString()}
              </b>
              <small>Payable before examination dates</small>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h3>Official Tuition Ledger & Receipts</h3>
                <p>Fee statements for Academic Session 2026–2027</p>
              </div>
              <div>
                {fee.status !== "Paid" ? (
                  <button className="btn primary" onClick={() => setPayModalOpen(true)}>
                    <CreditCard size={16} /> Pay Remaining Dues Online
                  </button>
                ) : (
                  <span className="badge badge-low"><CheckCircle2 size={14} /> Full Clearance Issued</span>
                )}
              </div>
            </div>

            <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 22 }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--line-light)", paddingBottom: 12, flexWrap: "wrap", gap: 10 }}>
                <div>
                  <strong>Official Receipt No:</strong> <code style={{ fontSize: 13 }}>{fee.receipt_no || "REC-PENDING"}</code>
                </div>
                <div>
                  <strong>Payment Date:</strong> {fee.last_payment_date || "—"}
                </div>
                <div>
                  <strong>Status:</strong> <span className={`badge badge-${fee.status === "Paid" ? "low" : "high"}`}>{fee.status}</span>
                </div>
              </div>

              <div style={{ marginTop: 14 }}>
                <table className="table">
                  <tbody>
                    <tr><td>Tuition & Laboratory Practical Fee</td><td style={{ textAlign: "right" }}>₹45,000.00</td></tr>
                    <tr><td>Campus Development & Digital Library Access</td><td style={{ textAlign: "right" }}>₹12,000.00</td></tr>
                    <tr><td>Examination & Student Welfare Fund</td><td style={{ textAlign: "right" }}>₹8,000.00</td></tr>
                    <tr style={{ fontWeight: 800, fontSize: 15 }}>
                      <td>Total Payable</td><td style={{ textAlign: "right" }}>₹{fee.total_due.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 7: STUDY MATERIALS
         ========================================================================= */}
      {activeTab === "materials" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Course Study Materials & Notes</h3>
              <p>Lecture slides, syllabus blueprints, and notes uploaded by department faculty</p>
            </div>
          </div>

          <div className="grid g-2">
            {[
              { code: "CS301", title: "Complete Unit 1-3 DSA Notes & Pseudo-Code", cat: "Notes", faculty: "Dr. Meera Iyer", date: "15 Oct 2026" },
              { code: "CS301", title: "Official Syllabus & Examination Blueprint 2026-27", cat: "Syllabus", faculty: "Dr. Meera Iyer", date: "10 Aug 2026" },
              { code: "CS302", title: "Operating Systems Concurrency & Semaphores Slides", cat: "Lecture Slides", faculty: "Prof. Rajesh Sharma", date: "22 Oct 2026" },
              { code: "CS303", title: "SQL Normalization & Relational Design Cheat Sheet", cat: "Reference Book", faculty: "Dr. Sunita Rao", date: "01 Nov 2026" },
              { code: "CS305", title: "Machine Learning Mathematical Foundations Handout", cat: "Notes", faculty: "Dr. Arvind Gupta", date: "08 Nov 2026" },
            ].map((m, idx) => (
              <div key={idx} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                    <span className="tag" style={{ fontSize: 11 }}>{m.code}</span>
                    <span className="tag" style={{ fontSize: 11, background: "var(--brand-soft)", color: "var(--brand)" }}>{m.cat}</span>
                  </div>
                  <b>{m.title}</b>
                  <small className="muted" style={{ display: "block", marginTop: 2 }}>Uploaded by {m.faculty} · {m.date}</small>
                </div>
                <a href="#download" onClick={(e) => { e.preventDefault(); toast.show(`Downloading ${m.title}...`, "ok"); }} className="btn sm">
                  <Download size={14} /> Download
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 8: LEAVES & GRIEVANCES
         ========================================================================= */}
      {activeTab === "leaves" && (
        <div className="grid g-2">
          {/* Apply Leave */}
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Apply for Academic Leave</h3>
                <p>Submit formal leave request to your faculty mentor</p>
              </div>
            </div>
            <form onSubmit={handleApplyLeave} className="stack">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label>Start Date</label>
                  <input type="text" placeholder="e.g., 25 Nov 2026" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} required />
                </div>
                <div>
                  <label>End Date</label>
                  <input type="text" placeholder="e.g., 27 Nov 2026" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} required />
                </div>
              </div>
              <div>
                <label>Reason for Leave</label>
                <textarea rows={3} placeholder="State specific reason..." value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} required />
              </div>
              <button type="submit" className="btn primary">Submit Leave Application</button>
            </form>

            <h4 style={{ fontSize: 15, marginTop: 24, marginBottom: 10 }}>Submitted Applications</h4>
            {d.leaves && d.leaves.length > 0 ? (
              <div style={{ display: "grid", gap: 8 }}>
                {d.leaves.map((l) => (
                  <div key={l.id} style={{ padding: "10px 14px", background: "var(--surface-alt)", borderRadius: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <b>{l.start_date} to {l.end_date}</b>
                      <span className={`badge badge-${l.status === "Approved" ? "low" : (l.status === "Rejected" ? "high" : "moderate")}`}>{l.status}</span>
                    </div>
                    <p style={{ fontSize: 13, margin: "4px 0" }}>{l.reason}</p>
                    {l.remarks && <small className="muted">Mentor remarks: {l.remarks}</small>}
                  </div>
                ))}
              </div>
            ) : <p className="muted small">No prior leaves submitted.</p>}
          </div>

          {/* Grievance Desk */}
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Submit Grievance / Complaint</h3>
                <p>Report academic, hostel, library, or transport issues to administration</p>
              </div>
            </div>
            <form onSubmit={handleSubmitComplaint} className="stack">
              <div>
                <label>Category</label>
                <select value={compCat} onChange={(e) => setCompCat(e.target.value)}>
                  <option value="Academic">Academic</option>
                  <option value="Hostel">Hostel & Accommodation</option>
                  <option value="Transport">Bus & Transport</option>
                  <option value="Library">Library Services</option>
                  <option value="Infrastructure">Infrastructure & Labs</option>
                  <option value="Fee">Fee & Accounts</option>
                </select>
              </div>
              <div>
                <label>Subject</label>
                <input type="text" placeholder="Brief subject line" value={compSubj} onChange={(e) => setCompSubj(e.target.value)} required />
              </div>
              <div>
                <label>Description</label>
                <textarea rows={3} placeholder="Detailed explanation..." value={compDesc} onChange={(e) => setCompDesc(e.target.value)} required />
              </div>
              <button type="submit" className="btn primary">Submit Ticket</button>
            </form>

            <h4 style={{ fontSize: 15, marginTop: 24, marginBottom: 10 }}>Grievance Status</h4>
            {d.complaints && d.complaints.length > 0 ? (
              <div style={{ display: "grid", gap: 8 }}>
                {d.complaints.map((c) => (
                  <div key={c.id} style={{ padding: "10px 14px", background: "var(--surface-alt)", borderRadius: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <b>{c.subject}</b>
                      <span className={`badge badge-${c.status === "Resolved" ? "low" : "moderate"}`}>{c.status}</span>
                    </div>
                    <p style={{ fontSize: 13, margin: "4px 0" }}>{c.description}</p>
                    {c.admin_reply && <small style={{ color: "var(--brand)" }}>Admin Reply: {c.admin_reply}</small>}
                  </div>
                ))}
              </div>
            ) : <p className="muted small">No grievance tickets lodged.</p>}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 9: PLACEMENTS & LIBRARY
         ========================================================================= */}
      {activeTab === "placements" && (
        <div className="grid g-2">
          {/* Placement Drives */}
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Campus Recruitment Drives</h3>
                <p>Active drives eligible for {p.branch} students</p>
              </div>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              {d.placements && d.placements.map((plc) => (
                <div key={plc.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "14px 16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b>{plc.company}</b>
                    <span className={`badge badge-${plc.eligible ? "low" : "high"}`}>
                      {plc.eligible ? "Eligible" : "CGPA Requirement Not Met"}
                    </span>
                  </div>
                  <p style={{ fontSize: 13, margin: "4px 0" }}>{plc.role} · <strong>{plc.package_lpa} LPA</strong></p>
                  <small className="muted">Minimum CGPA: {plc.min_cgpa} · Deadline: {plc.deadline}</small>
                </div>
              ))}
            </div>
          </div>

          {/* Library Books */}
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Issued Library Books</h3>
                <p>Central Library borrowing register</p>
              </div>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              {d.library && d.library.map((b) => (
                <div key={b.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "14px 16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <b>{b.title}</b>
                    <span className="tag">{b.status}</span>
                  </div>
                  <p style={{ fontSize: 13, margin: "4px 0" }}>Author: {b.author}</p>
                  <small className="muted">Due Date: <strong>{b.due_date}</strong> · Overdue Fine: ₹{b.fine}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 10: EXAMINATIONS ==================== */}
      {activeTab === "exams" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Examination Schedule & Admit Card</h3>
              <p>Official university datesheet and downloadable hall ticket</p>
            </div>
            <button className="btn primary sm" onClick={() => setAdmitModalOpen(true)}>
              <Printer size={14} /> View / Print Admit Card
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Course Code</th>
                  <th>Subject</th>
                  <th>Exam Hall</th>
                </tr>
              </thead>
              <tbody>
                {(d.exams || []).map((ex, i) => (
                  <tr key={i}>
                    <td><b>{ex.date}</b></td>
                    <td>{ex.time}</td>
                    <td><code>{ex.subject_code}</code></td>
                    <td>{ex.subject_name}</td>
                    <td><span className="tag">{ex.room || "Hall 101"}</span></td>
                  </tr>
                ))}
                {(d.exams || []).length === 0 && (
                  <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: 24 }}>No upcoming examinations scheduled.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 11: NOTICES ==================== */}
      {activeTab === "notices" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>University Notices & Circulars</h3>
              <p>Official announcements from the Registrar and Academic Deans</p>
            </div>
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {(d.notices || []).map((n) => (
              <div key={n.id} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: 10, background: "var(--surface-alt)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <b style={{ fontSize: 15 }}>{n.title}</b>
                  <div style={{ display: "flex", gap: 6 }}>
                    <span className="tag">{n.category}</span>
                    {n.priority === "High" && <span className="badge badge-high"><i></i>Urgent</span>}
                  </div>
                </div>
                <p style={{ fontSize: 13.5, color: "var(--ink-secondary)", margin: "4px 0 8px" }}>{n.content}</p>
                <small className="muted">Published: {n.created_at || "Recent"}</small>
              </div>
            ))}
            {(d.notices || []).length === 0 && (
              <p className="muted" style={{ textAlign: "center", padding: 24 }}>No official notices at this time.</p>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 12: CAMPUS EVENTS ==================== */}
      {activeTab === "events" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Campus Events & Workshops</h3>
              <p>Upcoming technical symposiums, hackathons, and university activities</p>
            </div>
          </div>
          <div className="grid g-2">
            {(d.events || []).map((ev, i) => (
              <div key={i} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: 10, background: "var(--surface-alt)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <b style={{ fontSize: 15 }}>{ev.title}</b>
                  <span className="tag">{ev.category || "Campus"}</span>
                </div>
                <p style={{ fontSize: 13, color: "var(--ink-secondary)", margin: "4px 0 8px" }}>{ev.description || "Official university event."}</p>
                <small className="muted">Date: <strong>{ev.date}</strong> · Venue: <strong>{ev.venue || "Main Auditorium"}</strong></small>
              </div>
            ))}
            {(d.events || []).length === 0 && (
              <p className="muted" style={{ textAlign: "center", padding: 24 }}>No upcoming campus events listed.</p>
            )}
          </div>
        </div>
      )}

      {/* Digital ID Card Modal */}
      <DigitalIdCard student={p} open={idModalOpen} onClose={() => setIdModalOpen(false)} />

      {/* Hall Ticket Admit Card Modal */}
      {admitModalOpen && (
        <div className="modal-overlay" onClick={() => setAdmitModalOpen(false)}>
          <div className="modal-window" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3>Official Examination Admit Card</h3>
              <button className="icon-btn" onClick={() => setAdmitModalOpen(false)}><ExternalLink size={18} /></button>
            </div>
            <div style={{ border: "2px solid #000", padding: 20, background: "#fff", color: "#000" }}>
              <div style={{ textAlign: "center", borderBottom: "2px solid #000", paddingBottom: 10, marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>CAMPORA UNIVERSITY</h3>
                <p style={{ fontSize: 12, margin: "2px 0" }}>MID-TERM EXAMINATION ADMIT CARD (HALL TICKET)</p>
                <small>Semester {p.semester} · Academic Year 2026-27</small>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 13, marginBottom: 14 }}>
                <div><strong>Student Name:</strong> {p.name}</div>
                <div><strong>Roll No / ID:</strong> {p.student_id}</div>
                <div><strong>Branch:</strong> {p.branch} Engineering</div>
                <div><strong>Examination Centre:</strong> Academic Block Hall 101</div>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #000", borderTop: "1px solid #000" }}>
                    <th style={{ textAlign: "left", padding: "6px 4px" }}>Date</th>
                    <th style={{ textAlign: "left", padding: "6px 4px" }}>Time</th>
                    <th style={{ textAlign: "left", padding: "6px 4px" }}>Course Code</th>
                    <th style={{ textAlign: "left", padding: "6px 4px" }}>Subject</th>
                  </tr>
                </thead>
                <tbody>
                  {d.exams.map((ex) => (
                    <tr key={ex.id} style={{ borderBottom: "1px solid #ddd" }}>
                      <td style={{ padding: "6px 4px" }}>{ex.date}</td>
                      <td style={{ padding: "6px 4px" }}>{ex.time_slot}</td>
                      <td style={{ padding: "6px 4px" }}>{ex.subject_code}</td>
                      <td style={{ padding: "6px 4px" }}>{ex.subject_name || ex.subject_code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24, fontSize: 11 }}>
                <div>Candidate Signature: _______________</div>
                <div>Controller of Examinations: [VERIFIED]</div>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
              <button className="btn" onClick={() => setAdmitModalOpen(false)}>Close</button>
              <button className="btn primary" onClick={() => window.print()}><Printer size={15} /> Print Admit Card</button>
            </div>
          </div>
        </div>
      )}

      {/* Pay Fee Modal */}
      {payModalOpen && (
        <div className="modal-overlay" onClick={() => setPayModalOpen(false)}>
          <div className="modal-window" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <h3>Settle Tuition Dues</h3>
            <p className="muted" style={{ margin: "6px 0 16px" }}>Outstanding Amount: <strong>₹{(fee.total_due - fee.paid_amount).toLocaleString()}</strong></p>
            <div className="stack">
              <div>
                <label>Payment Method</label>
                <select defaultValue="UPI">
                  <option value="UPI">Instant UPI (GooglePay / PhonePe / Paytm)</option>
                  <option value="NetBanking">NetBanking (SBI, HDFC, ICICI, Axis)</option>
                  <option value="Card">Debit / Credit Card</option>
                </select>
              </div>
              <button className="btn primary wide" onClick={handlePayFee}>
                Simulate Instant Payment (₹{(fee.total_due - fee.paid_amount).toLocaleString()})
              </button>
              <button className="btn wide" onClick={() => setPayModalOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Assignment Modal */}
      {submitModalOpen && selectedAssign && (
        <div className="modal-overlay" onClick={() => setSubmitModalOpen(false)}>
          <div className="modal-window" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <h3>Submit Assignment Work</h3>
            <p className="muted" style={{ margin: "4px 0 16px" }}>
              <strong>{selectedAssign.title}</strong> ({selectedAssign.subject_code})
            </p>
            <form onSubmit={handleSubmitAssignment} className="stack">
              <div>
                <label>Submission Link (Github repository, Drive link, or PDF document)</label>
                <input
                  type="url"
                  placeholder="https://github.com/..."
                  value={submissionUrl}
                  onChange={(e) => setSubmissionUrl(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn primary wide">Confirm Submission</button>
              <button type="button" className="btn wide" onClick={() => setSubmitModalOpen(false)}>Cancel</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
