import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  CheckCircle,
  XCircle,
  Clock,
  ClipboardList,
  Upload,
  BookOpen,
  AlertTriangle,
  FileText,
  Calendar,
  Layers,
  Search,
  Check,
  X,
  ExternalLink,
  PlusCircle
} from "lucide-react";
import { api } from "../api";
import { useLoad, useToast } from "../components/ui";

export default function TeacherPortal() {
  const toast = useToast();
  const nav = useNavigate();
  const [activeTab, setActiveTab] = useState("classes");
  const [selectedSubject, setSelectedSubject] = useState("CS301");
  const [attDate, setAttDate] = useState("20 Nov 2026");
  const [attStatuses, setAttStatuses] = useState({});
  const [attSearch, setAttSearch] = useState("");

  // Assignment creation form
  const [newAssignSubject, setNewAssignSubject] = useState("CS301");
  const [newAssignTitle, setNewAssignTitle] = useState("");
  const [newAssignDesc, setNewAssignDesc] = useState("");
  const [newAssignDue, setNewAssignDue] = useState("30 Nov 2026");
  const [newAssignMarks, setNewAssignMarks] = useState(100);

  // Material upload form
  const [matSubject, setMatSubject] = useState("CS301");
  const [matTitle, setMatTitle] = useState("");
  const [matCat, setMatCat] = useState("Notes");
  const [matUrl, setMatUrl] = useState("");

  // Leave review modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [leaveStatus, setLeaveStatus] = useState("Approved");
  const [leaveRemarks, setLeaveRemarks] = useState("");

  // Submissions modal
  const [subsModalOpen, setSubsModalOpen] = useState(false);
  const [selectedAssignForSubs, setSelectedAssignForSubs] = useState(null);
  const [subsData, setSubsData] = useState([]);
  const [gradeInput, setGradeInput] = useState({});
  const [feedbackInput, setFeedbackInput] = useState({});

  // Quick intervention modal from At-Risk Radar
  const [intStudent, setIntStudent] = useState(null);
  const [intAction, setIntAction] = useState("");
  const [intPriority, setIntPriority] = useState("High");
  const [intDue, setIntDue] = useState("");
  const [intAssignee, setIntAssignee] = useState("");
  const [intBusy, setIntBusy] = useState(false);

  const handleQuickIntervention = async (e) => {
    e.preventDefault();
    if (!intStudent || intAction.trim().length < 3) return;
    setIntBusy(true);
    try {
      await api.addIntervention(intStudent.student_id, intAction.trim(), {
        priority: intPriority,
        due_date: intDue || null,
        assigned_to_user_id: intAssignee ? Number(intAssignee) : null,
      });
      toast.show(`Intervention logged for ${intStudent.name}`, "ok");
      setIntStudent(null);
      setIntAction("");
      setIntDue("");
      setIntAssignee("");
    } catch (err) {
      toast.show(err.message, "err");
    } finally {
      setIntBusy(false);
    }
  };

  const dash = useLoad(() => api.teacherDashboard(), []);
  const classStudents = useLoad(() => api.classStudents(selectedSubject), [selectedSubject]);
  const assignees = useLoad(() => api.interventionAssignees(), []);

  if (dash.loading) {
    return <div className="loading"><div className="spinner" /> Loading faculty portal...</div>;
  }
  if (dash.error) {
    return <div className="errorbox"><h3>Error</h3><p>{dash.error}</p><button className="btn" onClick={dash.reload}>Retry</button></div>;
  }

  const d = dash.data;

  // Submit attendance roll call
  const handleSaveAttendance = async () => {
    const students = classStudents.data?.students || [];
    if (!students.length) return;

    const records = students.map((s) => ({
      student_id: s.student_id,
      status: attStatuses[s.student_id] || "Present",
    }));

    try {
      const res = await api.markAttendance({
        subject_code: selectedSubject,
        date: attDate,
        records: records,
      });
      toast.show(res.message, "ok");
      classStudents.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const setAllStatus = (status) => {
    const students = classStudents.data?.students || [];
    const newMap = {};
    students.forEach((s) => {
      newMap[s.student_id] = status;
    });
    setAttStatuses(newMap);
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!newAssignTitle) return;
    try {
      await api.createAssignment({
        subject_code: newAssignSubject,
        title: newAssignTitle,
        description: newAssignDesc,
        due_date: newAssignDue,
        max_marks: Number(newAssignMarks),
      });
      toast.show("Assignment created successfully!", "ok");
      setNewAssignTitle("");
      setNewAssignDesc("");
      dash.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleUploadMaterial = async (e) => {
    e.preventDefault();
    if (!matTitle) return;
    try {
      await api.uploadStudyMaterial({
        subject_code: matSubject,
        title: matTitle,
        category: matCat,
        file_url: matUrl,
      });
      toast.show("Study material published to student portal.", "ok");
      setMatTitle("");
      setMatUrl("");
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleReviewLeave = async () => {
    if (!selectedLeave) return;
    try {
      await api.reviewLeave(selectedLeave.id, { status: leaveStatus, remarks: leaveRemarks });
      toast.show(`Leave marked as ${leaveStatus}.`, "ok");
      setReviewModalOpen(false);
      dash.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const openSubmissions = async (assign) => {
    setSelectedAssignForSubs(assign);
    setSubsModalOpen(true);
    try {
      const res = await api.assignmentSubmissions(assign.id);
      setSubsData(res.submissions || []);
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleSaveGrade = async (subId) => {
    const gr = gradeInput[subId];
    if (gr === undefined || gr === "") {
      toast.show("Please enter a numeric grade.", "err");
      return;
    }
    try {
      await api.gradeSubmission(subId, {
        grade: Number(gr),
        feedback: feedbackInput[subId] || "Good work.",
      });
      toast.show("Grade recorded successfully.", "ok");
      if (selectedAssignForSubs) {
        const res = await api.assignmentSubmissions(selectedAssignForSubs.id);
        setSubsData(res.submissions || []);
      }
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  return (
    <div>
      {/* Top Banner */}
      <div className="card" style={{ background: "linear-gradient(135deg, #0F2744 0%, #1B365D 60%, #2E5B88 100%)", color: "#fff", border: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{d.faculty_name}</h1>
              <span className="tag" style={{ background: "rgba(255,255,255,0.2)", color: "#fff" }}>
                FACULTY MENTOR
              </span>
            </div>
            <p style={{ opacity: 0.85, fontSize: 13.5, marginTop: 4 }}>
              Department of Computer Science & Engineering · Supervising {d.total_students} Enrolled Students
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <span className="chip" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", borderColor: "transparent" }}>
              <strong>{d.at_risk_students?.length || 0}</strong> At-Risk Alerts
            </span>
            <span className="chip" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", borderColor: "transparent" }}>
              <strong>{d.pending_leaves?.length || 0}</strong> Leaves Pending
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-bar">
        {[
          { id: "classes", label: "My Classes & Sections", icon: BookOpen },
          { id: "attendance", label: "Daily Roll Call", icon: ClipboardList },
          { id: "assignments", label: "Assignments & Grading", icon: FileText, badge: d.assignments?.length },
          { id: "materials", label: "Study Material Upload", icon: Upload },
          { id: "leaves", label: "Student Leave Requests", icon: Clock, badge: d.pending_leaves?.length },
          { id: "radar", label: "At-Risk Radar", icon: AlertTriangle, badge: d.at_risk_students?.length },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              className={`tab-nav ${activeTab === t.id ? "active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              <Icon size={16} />
              {t.label}
              {t.badge ? <span className="tab-badge">{t.badge}</span> : null}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: MY CLASSES ==================== */}
      {activeTab === "classes" && (
        <div>
          <div className="grid g-3" style={{ marginBottom: 20 }}>
            {d.subjects.map((s) => (
              <div key={s.code} className="card" style={{ cursor: "pointer" }} onClick={() => { setSelectedSubject(s.code); setActiveTab("attendance"); }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                  <span className="tag" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>{s.code}</span>
                  <span className="tag">{s.credits} Credits</span>
                </div>
                <h3 style={{ fontSize: 16 }}>{s.name}</h3>
                <p className="muted small" style={{ margin: "4px 0 14px" }}>{s.branch} · Semester {s.semester}</p>
                <button className="btn sm primary" style={{ width: "100%" }}>
                  Take Attendance / View Students &rarr;
                </button>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h3>Students Enrolled in {selectedSubject}</h3>
                <p>Showing current class register</p>
              </div>
            </div>
            {classStudents.loading ? (
              <div className="loading"><div className="spinner" /> Loading students...</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student ID</th>
                      <th>Full Name</th>
                      <th>Branch & Sem</th>
                      <th>Classes Attended</th>
                      <th>Attendance Rate</th>
                      <th>Risk Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(classStudents.data?.students || []).map((st) => (
                      <tr key={st.student_id}>
                        <td><code>{st.student_id}</code></td>
                        <td><b>{st.name}</b></td>
                        <td>{st.branch} Sem {st.semester}</td>
                        <td>{st.attended_classes} / {st.total_classes}</td>
                        <td>
                          <div className="riskbar">
                            <div className="riskbar-track">
                              <div style={{ width: `${st.attendance_pct}%`, background: st.attendance_pct >= 75 ? "var(--low)" : "var(--high)" }} />
                            </div>
                            <span>{st.attendance_pct}%</span>
                          </div>
                        </td>
                        <td>
                          <span className={`badge badge-${st.risk_level === "High" ? "high" : (st.risk_level === "Moderate" ? "moderate" : "low")}`}>
                            <i></i>{st.risk_level}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DAILY ATTENDANCE MARKING ==================== */}
      {activeTab === "attendance" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Daily Roll Call Session</h3>
              <p>Mark attendance for class lectures. Records will immediately reflect on the Student Portal.</p>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn sm" onClick={() => setAllStatus("Present")}>
                <Check size={14} color="var(--low)" /> Mark All Present
              </button>
              <button className="btn sm" onClick={() => setAllStatus("Absent")}>
                <X size={14} color="var(--high)" /> Mark All Absent
              </button>
              <button className="btn sm primary" onClick={handleSaveAttendance}>
                <CheckCircle size={15} /> Save & Submit Attendance
              </button>
            </div>
          </div>

          <div className="toolbar">
            <div>
              <label>Subject</label>
              <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}>
                {d.subjects.map((s) => (
                  <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Session Date</label>
              <input type="text" value={attDate} onChange={(e) => setAttDate(e.target.value)} style={{ width: 160 }} />
            </div>
            <div>
              <label>Filter Student</label>
              <input
                type="text"
                value={attSearch}
                onChange={(e) => setAttSearch(e.target.value)}
                placeholder="Search ID or name…"
                style={{ width: 200 }}
              />
            </div>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Student Name</th>
                  <th>Historical %</th>
                  <th>Mark Today's Status</th>
                </tr>
              </thead>
              <tbody>
                {(classStudents.data?.students || [])
                  .filter((st) => {
                    const q = attSearch.trim().toLowerCase();
                    if (!q) return true;
                    return st.student_id.toLowerCase().includes(q) || (st.name || "").toLowerCase().includes(q);
                  })
                  .map((st) => {
                  const currentStatus = attStatuses[st.student_id] || "Present";
                  return (
                    <tr key={st.student_id}>
                      <td><code>{st.student_id}</code></td>
                      <td><b>{st.name}</b></td>
                      <td>
                        <span className={`tag ${st.attendance_pct >= 75 ? "" : "badge-high"}`}>
                          {st.attendance_pct}%
                        </span>
                      </td>
                      <td>
                        <div className="seg">
                          <button
                            type="button"
                            className={currentStatus === "Present" ? "on" : ""}
                            onClick={() => setAttStatuses({ ...attStatuses, [st.student_id]: "Present" })}
                            style={{ color: currentStatus === "Present" ? "var(--low)" : "" }}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            className={currentStatus === "Late" ? "on" : ""}
                            onClick={() => setAttStatuses({ ...attStatuses, [st.student_id]: "Late" })}
                            style={{ color: currentStatus === "Late" ? "var(--mod)" : "" }}
                          >
                            Late
                          </button>
                          <button
                            type="button"
                            className={currentStatus === "Absent" ? "on" : ""}
                            onClick={() => setAttStatuses({ ...attStatuses, [st.student_id]: "Absent" })}
                            style={{ color: currentStatus === "Absent" ? "var(--high)" : "" }}
                          >
                            Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: ASSIGNMENTS & GRADING ==================== */}
      {activeTab === "assignments" && (
        <div className="grid g-2-3">
          {/* Create Assignment */}
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Create New Assignment</h3>
                <p>Post coursework for your students</p>
              </div>
            </div>
            <form onSubmit={handleCreateAssignment} className="stack">
              <div>
                <label>Course</label>
                <select value={newAssignSubject} onChange={(e) => setNewAssignSubject(e.target.value)}>
                  {d.subjects.map((s) => (
                    <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Assignment Title</label>
                <input type="text" placeholder="e.g., Graph Dijkstra Implementation" value={newAssignTitle} onChange={(e) => setNewAssignTitle(e.target.value)} required />
              </div>
              <div>
                <label>Description / Problem Statement</label>
                <textarea rows={3} placeholder="Requirements and grading rubric..." value={newAssignDesc} onChange={(e) => setNewAssignDesc(e.target.value)} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label>Due Date</label>
                  <input type="text" value={newAssignDue} onChange={(e) => setNewAssignDue(e.target.value)} required />
                </div>
                <div>
                  <label>Max Marks</label>
                  <input type="number" value={newAssignMarks} onChange={(e) => setNewAssignMarks(e.target.value)} required />
                </div>
              </div>
              <button type="submit" className="btn primary">Publish Assignment</button>
            </form>
          </div>

          {/* List Assignments */}
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Active Coursework</h3>
                <p>Track submissions and grade student work</p>
              </div>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              {d.assignments.map((a) => (
                <div key={a.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                      <span className="tag">{a.subject_code}</span>
                      <small className="muted">Due: {a.due_date}</small>
                    </div>
                    <b>{a.title}</b>
                    <small className="muted" style={{ display: "block", marginTop: 2 }}>
                      Max Marks: {a.max_marks} · {a.submissions_count} student(s) submitted
                    </small>
                  </div>
                  <button className="btn sm primary" onClick={() => openSubmissions(a)}>
                    Review Submissions &rarr;
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: STUDY MATERIAL UPLOAD ==================== */}
      {activeTab === "materials" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <div className="card-head">
            <div>
              <h3>Upload Study Material</h3>
              <p>Distribute course notes, presentations, and syllabus sheets directly to students</p>
            </div>
          </div>
          <form onSubmit={handleUploadMaterial} className="stack">
            <div>
              <label>Course</label>
              <select value={matSubject} onChange={(e) => setMatSubject(e.target.value)}>
                {d.subjects.map((s) => (
                  <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Resource Title</label>
              <input type="text" placeholder="e.g., Unit 4 Memory Architecture Slides" value={matTitle} onChange={(e) => setMatTitle(e.target.value)} required />
            </div>
            <div>
              <label>Category</label>
              <select value={matCat} onChange={(e) => setMatCat(e.target.value)}>
                <option value="Notes">Lecture Notes</option>
                <option value="Lecture Slides">Lecture Presentation / Slides</option>
                <option value="Syllabus">Syllabus & Blueprint</option>
                <option value="Reference Book">Reference Material</option>
              </select>
            </div>
            <div>
              <label>Document URL or Repository Link</label>
              <input type="url" placeholder="https://..." value={matUrl} onChange={(e) => setMatUrl(e.target.value)} />
            </div>
            <button type="submit" className="btn primary">Share Resource with Class</button>
          </form>
        </div>
      )}

      {/* ==================== TAB 5: LEAVE APPROVALS ==================== */}
      {activeTab === "leaves" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Student Leave Applications</h3>
              <p>Review leave requests submitted by students in your mentor sections</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Duration</th>
                  <th>Reason</th>
                  <th>Date Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {d.pending_leaves && d.pending_leaves.length > 0 ? (
                  d.pending_leaves.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <b>{l.student_name}</b>
                        <code>{l.student_id}</code>
                      </td>
                      <td>{l.start_date} to {l.end_date}</td>
                      <td>{l.reason}</td>
                      <td>{l.date}</td>
                      <td><span className="badge badge-moderate">Pending</span></td>
                      <td>
                        <button
                          className="btn sm primary"
                          onClick={() => { setSelectedLeave(l); setReviewModalOpen(true); }}
                        >
                          Review & Action
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: 32 }} className="muted">
                      No pending leave requests to review!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: AT-RISK RADAR ==================== */}
      {activeTab === "radar" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>At-Risk Early Intervention Radar</h3>
              <p>Identified by the trained Machine Learning Model based on recent attendance, grades, and LMS activity</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Full Name</th>
                  <th>Branch & Sem</th>
                  <th>Calculated Risk Score</th>
                  <th>Risk Tier</th>
                  <th>Primary SHAP Driver</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {d.at_risk_students && d.at_risk_students.length > 0 ? (
                  d.at_risk_students.map((st) => (
                    <tr key={st.student_id} className={st.level === "High" ? "row-high" : "row-moderate"}>
                      <td><code>{st.student_id}</code></td>
                      <td><b>{st.name}</b></td>
                      <td>{st.branch} Sem {st.semester}</td>
                      <td>
                        <div className="riskbar">
                          <div className="riskbar-track">
                            <div style={{ width: `${st.risk_score * 100}%`, background: st.level === "High" ? "var(--high)" : "var(--mod)" }} />
                          </div>
                          <span>{(st.risk_score * 100).toFixed(0)}%</span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${st.level === "High" ? "high" : "moderate"}`}>
                          <i></i>{st.level}
                        </span>
                      </td>
                      <td>
                        {st.drivers && st.drivers.length > 0 ? (
                          <span><b>{st.drivers[0].label}</b> ({st.drivers[0].action || st.drivers[0].value})</span>
                        ) : "—"}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button className="btn sm" onClick={() => nav(`/students/${st.student_id}`)}>
                            <ExternalLink size={13} /> View Profile
                          </button>
                          <button
                            className="btn sm primary"
                            onClick={() => {
                              setIntStudent(st);
                              setIntAction(st.drivers?.[0]?.action || "");
                              setIntPriority(st.level === "High" ? "High" : "Medium");
                            }}
                          >
                            <PlusCircle size={13} /> Log Intervention
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: 32 }} className="muted">
                      No students currently flagged in the At-Risk radar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Intervention Modal */}
      {intStudent && (
        <div className="modal-overlay" onClick={() => setIntStudent(null)}>
          <div className="modal-window" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <h3>Log Intervention — {intStudent.name}</h3>
            <p className="muted" style={{ margin: "4px 0 14px" }}>
              <code>{intStudent.student_id}</code> · {intStudent.branch} Sem {intStudent.semester} · {intStudent.level} Risk
            </p>
            <form className="stack" onSubmit={handleQuickIntervention}>
              <div>
                <label>Action Plan</label>
                <input
                  value={intAction}
                  onChange={(e) => setIntAction(e.target.value)}
                  placeholder="Describe mentor follow-up or remedial plan…"
                  required
                  minLength={3}
                />
              </div>
              <div className="grid g-2">
                <div>
                  <label>Priority</label>
                  <select value={intPriority} onChange={(e) => setIntPriority(e.target.value)}>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label>Due Date (Optional)</label>
                  <input type="date" value={intDue} onChange={(e) => setIntDue(e.target.value)} />
                </div>
              </div>
              <div>
                <label>Assign To (Optional)</label>
                <select value={intAssignee} onChange={(e) => setIntAssignee(e.target.value)}>
                  <option value="">Unassigned</option>
                  {(assignees.data || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role}{u.department ? ` · ${u.department}` : ""})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
                <button type="button" className="btn" onClick={() => setIntStudent(null)}>Cancel</button>
                <button type="submit" className="btn primary" disabled={intBusy || intAction.trim().length < 3}>
                  {intBusy ? "Saving…" : "Save Intervention"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Review Modal */}
      {reviewModalOpen && selectedLeave && (
        <div className="modal-overlay" onClick={() => setReviewModalOpen(false)}>
          <div className="modal-window" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h3>Review Leave Application</h3>
            <p className="muted" style={{ margin: "4px 0 16px" }}>
              Student: <strong>{selectedLeave.student_name}</strong> ({selectedLeave.student_id})
            </p>
            <div style={{ background: "var(--surface-alt)", padding: 12, borderRadius: 8, marginBottom: 16 }}>
              <strong>Duration:</strong> {selectedLeave.start_date} to {selectedLeave.end_date}<br />
              <strong>Reason:</strong> {selectedLeave.reason}
            </div>
            <div className="stack">
              <div>
                <label>Decision</label>
                <select value={leaveStatus} onChange={(e) => setLeaveStatus(e.target.value)}>
                  <option value="Approved">Approve Leave</option>
                  <option value="Rejected">Reject Leave</option>
                </select>
              </div>
              <div>
                <label>Mentor Feedback / Remarks</label>
                <input
                  type="text"
                  placeholder="e.g., Approved. Please collect assignment notes."
                  value={leaveRemarks}
                  onChange={(e) => setLeaveRemarks(e.target.value)}
                />
              </div>
              <button className="btn primary wide" onClick={handleReviewLeave}>Save Decision</button>
              <button className="btn wide" onClick={() => setReviewModalOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Submissions Modal */}
      {subsModalOpen && selectedAssignForSubs && (
        <div className="modal-overlay" onClick={() => setSubsModalOpen(false)}>
          <div className="modal-window" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 650 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3>Submissions: {selectedAssignForSubs.title}</h3>
              <button className="icon-btn" onClick={() => setSubsModalOpen(false)}><X size={18} /></button>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Submitted Link</th>
                    <th>Grade / {selectedAssignForSubs.max_marks}</th>
                    <th>Feedback</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {subsData.map((sub) => (
                    <tr key={sub.id}>
                      <td><b>{sub.student_name}</b><small>{sub.student_id}</small></td>
                      <td>
                        <a href={sub.content_url} target="_blank" rel="noreferrer" className="link" style={{ fontSize: 12 }}>
                          View Solution &rarr;
                        </a>
                      </td>
                      <td style={{ width: 90 }}>
                        <input
                          type="number"
                          defaultValue={sub.grade ?? ""}
                          placeholder="Marks"
                          onChange={(e) => setGradeInput({ ...gradeInput, [sub.id]: e.target.value })}
                          style={{ margin: 0, padding: "5px 8px" }}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          defaultValue={sub.feedback ?? ""}
                          placeholder="Feedback"
                          onChange={(e) => setFeedbackInput({ ...feedbackInput, [sub.id]: e.target.value })}
                          style={{ margin: 0, padding: "5px 8px" }}
                        />
                      </td>
                      <td>
                        <button className="btn sm primary" onClick={() => handleSaveGrade(sub.id)}>
                          Save
                        </button>
                      </td>
                    </tr>
                  ))}
                  {subsData.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", padding: 24 }} className="muted">
                        No student submissions recorded for this assignment yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
