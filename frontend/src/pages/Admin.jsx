import { useState } from "react";
import {
  Shield,
  Users,
  BookOpen,
  CreditCard,
  Bell,
  HelpCircle,
  Activity,
  Plus,
  Trash2,
  CheckCircle2,
  Search,
  Filter
} from "lucide-react";
import { api } from "../api";
import { Card, PageHead, Loading, ErrorBox, ConfirmDialog, useLoad, useToast } from "../components/ui";

export default function Admin() {
  const toast = useToast();
  const [tab, setTab] = useState("overview");
  const [confirmCourse, setConfirmCourse] = useState(null);
  const [userSearch, setUserSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");

  // User form
  const [userForm, setUserForm] = useState({ username: "", password: "", full_name: "", role: "teacher", student_id: "" });
  // Course form
  const [courseCode, setCourseCode] = useState("");
  const [courseName, setCourseName] = useState("");
  const [courseBranch, setCourseBranch] = useState("CSE");
  const [courseSem, setCourseSem] = useState(5);
  const [courseCredits, setCourseCredits] = useState(4);
  const [courseFaculty, setCourseFaculty] = useState("");
  // Notice form
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [noticeCat, setNoticeCat] = useState("General");
  const [noticePriority, setNoticePriority] = useState("Normal");
  const [noticeTarget, setNoticeTarget] = useState("all");
  // Grievance reply
  const [replyText, setReplyText] = useState({});
  // Fee search
  const [feeFilter, setFeeFilter] = useState("");

  const overview = useLoad(api.adminOverview, []);
  const users = useLoad(api.users, []);
  const courses = useLoad(api.adminCourses, []);
  const feeLedger = useLoad(api.adminFeeLedger, []);
  const complaints = useLoad(api.adminComplaints, []);
  const notices = useLoad(api.notices, []);
  const audit = useLoad(api.audit, []);

  // Handlers
  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await api.addUser({
        ...userForm,
        student_id: userForm.role === "student" ? userForm.student_id : null,
      });
      toast.show("User account created successfully.", "ok");
      setUserForm({ username: "", password: "", full_name: "", role: "teacher", student_id: "" });
      users.reload();
      audit.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    if (!courseCode || !courseName) return;
    try {
      await api.createCourse({
        code: courseCode,
        name: courseName,
        branch: courseBranch,
        semester: Number(courseSem),
        credits: Number(courseCredits),
        faculty: courseFaculty || "Faculty Member",
      });
      toast.show(`Course ${courseCode} added.`, "ok");
      setCourseCode("");
      setCourseName("");
      setCourseFaculty("");
      courses.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleDeleteCourse = (code) => {
    setConfirmCourse(code);
  };

  const confirmDeleteCourse = async () => {
    if (!confirmCourse) return;
    const code = confirmCourse;
    setConfirmCourse(null);
    try {
      await api.deleteCourse(code);
      toast.show(`Course ${code} deleted.`, "ok");
      courses.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handlePublishNotice = async (e) => {
    e.preventDefault();
    if (!noticeTitle || !noticeContent) return;
    try {
      await api.createNotice({
        title: noticeTitle,
        content: noticeContent,
        category: noticeCat,
        priority: noticePriority,
        target_role: noticeTarget,
      });
      toast.show("Notice published to university portal.", "ok");
      setNoticeTitle("");
      setNoticeContent("");
      notices.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const handleResolveComplaint = async (id) => {
    const text = replyText[id];
    if (!text) {
      toast.show("Please enter resolution remarks.", "err");
      return;
    }
    try {
      await api.resolveComplaint(id, { status: "Resolved", admin_reply: text });
      toast.show("Grievance ticket marked Resolved.", "ok");
      complaints.reload();
    } catch (err) {
      toast.show(err.message, "err");
    }
  };

  const ov = overview.data;

  return (
    <div>
      <PageHead
        title="CAMPORA Administration"
        subtitle="Enterprise campus analytics, user credentials, curriculum registry, fee ledger, and official notices."
      />

      {/* Tabs */}
      <div className="tabs-bar">
        {[
          { id: "overview", label: "University Analytics", icon: Activity },
          { id: "users", label: "User Accounts", icon: Users, badge: users.data?.length },
          { id: "courses", label: "Curriculum & Courses", icon: BookOpen, badge: courses.data?.length },
          { id: "fees", label: "Fee Ledger", icon: CreditCard },
          { id: "notices", label: "Notices Publisher", icon: Bell, badge: notices.data?.length },
          { id: "complaints", label: "Student Grievances", icon: HelpCircle, badge: complaints.data?.filter(c => c.status !== "Resolved").length },
          { id: "audit", label: "Audit Log", icon: Shield },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              className={`tab-nav ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              <Icon size={16} />
              {t.label}
              {t.badge !== undefined && t.badge > 0 ? <span className="tab-badge">{t.badge}</span> : null}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {tab === "overview" && (
        <div>
          {overview.loading ? <Loading /> : overview.error ? <ErrorBox message={overview.error} onRetry={overview.reload} /> : (
            <div>
              <div className="kpis">
                <div className="kpi" style={{ "--tone": "var(--brand)" }}>
                  <span>Enrolled Students</span>
                  <b>{ov.students_count}</b>
                  <small>Active in Database</small>
                </div>
                <div className="kpi" style={{ "--tone": "var(--brand-accent)" }}>
                  <span>Faculty Members</span>
                  <b>{ov.faculty_count}</b>
                  <small>Teaching Staff</small>
                </div>
                <div className="kpi" style={{ "--tone": "var(--low)" }}>
                  <span>Fee Collection</span>
                  <b>{ov.fee_stats?.collection_pct}%</b>
                  <small>₹{(ov.fee_stats?.total_collected || 0).toLocaleString()} Collected</small>
                </div>
                <div className="kpi" style={{ "--tone": "var(--high)" }}>
                  <span>High Risk Students</span>
                  <b style={{ color: "var(--high)" }}>{ov.risk_distribution?.High || 0}</b>
                  <small>Flagged by ML Model</small>
                </div>
                <div className="kpi" style={{ "--tone": "var(--mod)" }}>
                  <span>Moderate Risk</span>
                  <b style={{ color: "var(--mod)" }}>{ov.risk_distribution?.Moderate || 0}</b>
                  <small>Under Early Monitoring</small>
                </div>
              </div>

              <div className="grid g-2">
                <div className="card">
                  <div className="card-head">
                    <div>
                      <h3>Departmental Enrollment Distribution</h3>
                      <p>Students per engineering branch</p>
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: 10 }}>
                    {(ov.branches || []).map((b) => (
                      <div key={b.branch} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "var(--surface-alt)", borderRadius: 8 }}>
                        <b>{b.branch} Engineering</b>
                        <span className="tag">{b.count} Students</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="card-head">
                    <div>
                      <h3>System Operational Status</h3>
                      <p>Backend microservices and integrity verification</p>
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line-light)" }}>
                      <span>ML Predictor Engine</span>
                      <span className="badge badge-low"><CheckCircle2 size={12} /> Active (Random Forest)</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line-light)" }}>
                      <span>Decision Threshold</span>
                      <strong>0.37 (Optimal F1/Recall)</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line-light)" }}>
                      <span>Database Engine</span>
                      <strong>SQLite (data/app.db)</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line-light)" }}>
                      <span>Pending Grievances</span>
                      <span className="tag">{ov.pending_complaints} Open</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
                      <span>Pending Leaves</span>
                      <span className="tag">{ov.pending_leaves} Pending</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: USER ACCOUNTS ==================== */}
      {tab === "users" && (
        <div className="grid g-3-2">
          <Card
            title="User Accounts"
            action={
              <div style={{ position: "relative" }}>
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search user or role…"
                  style={{ width: 200, padding: "6px 10px", fontSize: 13 }}
                />
              </div>
            }
          >
            {users.loading ? <Loading /> : users.error ? <ErrorBox message={users.error} onRetry={users.reload} /> : (
              <div className="table-wrap tall">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Username</th>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Student ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.data
                      .filter((u) => {
                        const q = userSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          u.username.toLowerCase().includes(q) ||
                          (u.name || "").toLowerCase().includes(q) ||
                          u.role.toLowerCase().includes(q) ||
                          (u.student_id || "").toLowerCase().includes(q)
                        );
                      })
                      .map((u) => (
                      <tr key={u.username}>
                        <td><code>{u.username}</code></td>
                        <td><b>{u.name}</b></td>
                        <td>
                          <span className={`tag ${u.role === "admin" ? "badge-high" : (u.role === "teacher" ? "badge-low" : "")}`}>
                            {u.role}
                          </span>
                        </td>
                        <td>{u.student_id || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Add New User Account">
            <form className="stack" onSubmit={handleCreateUser}>
              <div>
                <label>Full Name</label>
                <input
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  placeholder="e.g. Dr. Priya Sharma"
                  required
                />
              </div>
              <div>
                <label>Username</label>
                <input
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  placeholder="e.g. priya.sharma"
                  minLength={3}
                  required
                />
              </div>
              <div>
                <label>Password</label>
                <input
                  type="password"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  minLength={6}
                  required
                />
              </div>
              <div>
                <label>Role</label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  <option value="teacher">Teacher / Faculty Mentor</option>
                  <option value="admin">Administrator</option>
                  <option value="student">Student</option>
                </select>
              </div>
              {userForm.role === "student" && (
                <div>
                  <label>Linked Student ID</label>
                  <input
                    value={userForm.student_id}
                    onChange={(e) => setUserForm({ ...userForm, student_id: e.target.value })}
                    placeholder="e.g. S2001"
                    required
                  />
                </div>
              )}
              <button type="submit" className="btn primary">Create Account</button>
            </form>
          </Card>
        </div>
      )}

      {/* ==================== TAB 3: CURRICULUM & COURSES ==================== */}
      {tab === "courses" && (
        <div className="grid g-3-2">
          <Card title="University Course Catalog">
            {courses.loading ? <Loading /> : courses.error ? <ErrorBox message={courses.error} onRetry={courses.reload} /> : (
              <div className="table-wrap tall">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Course Name</th>
                      <th>Branch & Sem</th>
                      <th>Credits</th>
                      <th>Faculty</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courses.data.map((c) => (
                      <tr key={c.code}>
                        <td><code>{c.code}</code></td>
                        <td><b>{c.name}</b></td>
                        <td>{c.branch} Sem {c.semester}</td>
                        <td>{c.credits}</td>
                        <td>{c.faculty}</td>
                        <td>
                          <button
                            className="btn sm"
                            style={{ color: "var(--high)", borderColor: "transparent" }}
                            onClick={() => handleDeleteCourse(c.code)}
                            title="Delete course"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Add New Course">
            <form onSubmit={handleCreateCourse} className="stack">
              <div>
                <label>Course Code</label>
                <input
                  type="text"
                  placeholder="e.g. CS401"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  required
                />
              </div>
              <div>
                <label>Course Title</label>
                <input
                  type="text"
                  placeholder="e.g. Distributed Cloud Computing"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label>Branch</label>
                  <select value={courseBranch} onChange={(e) => setCourseBranch(e.target.value)}>
                    <option value="CSE">CSE</option>
                    <option value="IT">IT</option>
                    <option value="ECE">ECE</option>
                    <option value="ME">ME</option>
                    <option value="CE">CE</option>
                  </select>
                </div>
                <div>
                  <label>Semester</label>
                  <input
                    type="number"
                    value={courseSem}
                    onChange={(e) => setCourseSem(e.target.value)}
                    min={1}
                    max={8}
                    required
                  />
                </div>
              </div>
              <div>
                <label>Credits</label>
                <input
                  type="number"
                  value={courseCredits}
                  onChange={(e) => setCourseCredits(e.target.value)}
                  min={1}
                  max={6}
                  required
                />
              </div>
              <div>
                <label>Faculty In-Charge</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Ramesh Kumar"
                  value={courseFaculty}
                  onChange={(e) => setCourseFaculty(e.target.value)}
                />
              </div>
              <button type="submit" className="btn primary">Register Course</button>
            </form>
          </Card>
        </div>
      )}

      {/* ==================== TAB 4: FEE LEDGER ==================== */}
      {tab === "fees" && (
        <Card title="University Fee Ledger">
          <div className="toolbar">
            <div className="search">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search by student name or ID..."
                value={feeFilter}
                onChange={(e) => setFeeFilter(e.target.value)}
              />
            </div>
          </div>
          {feeLedger.loading ? <Loading /> : (
            <div className="table-wrap tall">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    <th>Branch & Sem</th>
                    <th>Total Due</th>
                    <th>Paid Amount</th>
                    <th>Balance</th>
                    <th>Status</th>
                    <th>Receipt No</th>
                  </tr>
                </thead>
                <tbody>
                  {(feeLedger.data || [])
                    .filter((f) => !feeFilter || (f.student_name + f.student_id).toLowerCase().includes(feeFilter.toLowerCase()))
                    .map((f) => (
                      <tr key={f.id}>
                        <td><code>{f.student_id}</code></td>
                        <td><b>{f.student_name}</b></td>
                        <td>{f.branch} Sem {f.semester}</td>
                        <td>₹{f.total_due.toLocaleString()}</td>
                        <td style={{ color: "var(--low)" }}>₹{f.paid_amount.toLocaleString()}</td>
                        <td style={{ color: f.balance > 0 ? "var(--high)" : "inherit" }}>
                          ₹{f.balance.toLocaleString()}
                        </td>
                        <td>
                          <span className={`badge badge-${f.status === "Paid" ? "low" : (f.status === "Partial" ? "moderate" : "high")}`}>
                            <i></i>{f.status}
                          </span>
                        </td>
                        <td><code>{f.receipt_no || "—"}</code></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ==================== TAB 5: NOTICES ==================== */}
      {tab === "notices" && (
        <div className="grid g-3-2">
          <Card title="Official Announcements & Notices">
            {notices.loading ? <Loading /> : (
              <div style={{ display: "grid", gap: 12 }}>
                {(notices.data || []).map((n) => (
                  <div key={n.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "14px 16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <span className="tag">{n.category}</span>
                        <span className={`tag ${n.priority === "High" ? "badge-high" : ""}`}>{n.priority} Priority</span>
                      </div>
                      <small className="muted">{n.date}</small>
                    </div>
                    <b style={{ fontSize: 14.5, display: "block", margin: "6px 0 4px" }}>{n.title}</b>
                    <p style={{ fontSize: 13, color: "var(--ink-secondary)" }}>{n.content}</p>
                    <small className="muted" style={{ marginTop: 6 }}>Posted by: {n.posted_by} · Audience: {n.target_role}</small>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Publish New Notice">
            <form onSubmit={handlePublishNotice} className="stack">
              <div>
                <label>Notice Title</label>
                <input
                  type="text"
                  placeholder="e.g. End Semester Exam Registration"
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label>Category</label>
                <select value={noticeCat} onChange={(e) => setNoticeCat(e.target.value)}>
                  <option value="Academic">Academic</option>
                  <option value="Exam">Exam</option>
                  <option value="Placement">Placement</option>
                  <option value="Event">Event</option>
                  <option value="General">General</option>
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label>Priority</label>
                  <select value={noticePriority} onChange={(e) => setNoticePriority(e.target.value)}>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label>Audience</label>
                  <select value={noticeTarget} onChange={(e) => setNoticeTarget(e.target.value)}>
                    <option value="all">Everyone</option>
                    <option value="student">Students Only</option>
                    <option value="teacher">Faculty Only</option>
                  </select>
                </div>
              </div>
              <div>
                <label>Notice Content</label>
                <textarea
                  rows={4}
                  placeholder="Complete text of notice..."
                  value={noticeContent}
                  onChange={(e) => setNoticeContent(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn primary">Publish Announcement</button>
            </form>
          </Card>
        </div>
      )}

      {/* ==================== TAB 6: COMPLAINTS / GRIEVANCES ==================== */}
      {tab === "complaints" && (
        <Card title="Student Grievance Resolution Desk">
          {complaints.loading ? <Loading /> : (
            <div style={{ display: "grid", gap: 14 }}>
              {(complaints.data || []).map((c) => (
                <div key={c.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <span className="tag" style={{ marginRight: 8 }}>{c.category}</span>
                      <b style={{ fontSize: 15 }}>{c.subject}</b>
                    </div>
                    <span className={`badge badge-${c.status === "Resolved" ? "low" : "moderate"}`}>{c.status}</span>
                  </div>
                  <p style={{ fontSize: 13.5, margin: "8px 0" }}>{c.description}</p>
                  <small className="muted">Submitted by: {c.student_name} ({c.student_id}) on {c.date}</small>

                  {c.admin_reply ? (
                    <div style={{ marginTop: 10, padding: "8px 12px", background: "var(--surface-alt)", borderRadius: 6, fontSize: 13 }}>
                      <strong>Resolution:</strong> {c.admin_reply}
                    </div>
                  ) : (
                    <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Type resolution reply..."
                        value={replyText[c.id] || ""}
                        onChange={(e) => setReplyText({ ...replyText, [c.id]: e.target.value })}
                        style={{ margin: 0, padding: "6px 10px" }}
                      />
                      <button className="btn sm primary" onClick={() => handleResolveComplaint(c.id)}>
                        Resolve Ticket
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {(complaints.data || []).length === 0 && (
                <p className="muted" style={{ textAlign: "center", padding: 24 }}>No grievance tickets submitted.</p>
              )}
            </div>
          )}
        </Card>
      )}

      {/* ==================== TAB 7: AUDIT LOG ==================== */}
      {tab === "audit" && (
        <Card
          title="Recent Activity & Audit Trail"
          subtitle="System events, uploads, predictions, and role actions (last 80)"
          action={
            <input
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter user or event…"
              style={{ width: 220, padding: "6px 10px", fontSize: 13 }}
            />
          }
        >
          {audit.loading ? <Loading /> : audit.error ? <ErrorBox message={audit.error} onRetry={audit.reload} /> : (
            <div className="table-wrap tall">
              <table className="table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>User</th>
                    <th>Event</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data
                    .filter((a) => {
                      const q = auditSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        (a.user || "").toLowerCase().includes(q) ||
                        (a.event || "").toLowerCase().includes(q) ||
                        (a.detail || "").toLowerCase().includes(q)
                      );
                    })
                    .map((a, i) => (
                    <tr key={i}>
                      <td><small>{a.time}</small></td>
                      <td><b>{a.user}</b></td>
                      <td><span className="tag">{a.event}</span></td>
                      <td>{a.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(confirmCourse)}
        title="Delete Course"
        message={`Are you sure you want to remove course ${confirmCourse} from the university curriculum? This action cannot be undone.`}
        confirmLabel="Delete Course"
        danger
        onConfirm={confirmDeleteCourse}
        onCancel={() => setConfirmCourse(null)}
      />
    </div>
  );
}
