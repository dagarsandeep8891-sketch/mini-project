import { useState, useEffect } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  UploadCloud,
  ClipboardList,
  BrainCircuit,
  Shield,
  Bell,
  LogOut,
  GraduationCap,
  Calculator,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Sparkles,
  HelpCircle,
  Calendar,
  FileText,
  CreditCard,
  QrCode,
  ScanLine,
  Library,
  Megaphone,
  Briefcase,
  MapPin,
  UserCheck,
  BookMarked,
  ClipboardCheck,
  MessageSquare,
  BellRing,
  Settings,
  X
} from "lucide-react";
import { api, session } from "../api";
import { useLoad, useToast } from "./ui";
import { isPushSupported, enablePushNotifications, disablePushNotifications } from "../pushClient";
import AiAssistant from "./AiAssistant";
import CamporaLogo from "./CamporaLogo";

const ROUTE_TITLES = {
  "/": "Dashboard",
  "/id-card": "Digital ID Card",
  "/scanner": "ID Verification Scanner",
  "/calculator": "AI Risk Self-Check",
  "/dashboard": "Risk Analytics Dashboard",
  "/students": "Student Directory",
  "/alerts": "Early Risk Alerts",
  "/interventions": "Interventions Log",
  "/upload": "Data Ingestion",
  "/model": "ML Model Diagnostics",
  "/admin": "Administration Central",
  "/teacher-portal": "Faculty Workspace",
  "/hod-portal": "HOD Department Console",
  "/student-portal": "Student Portal",
};

export default function Layout({ user }) {
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [openAlerts, setOpenAlerts] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [pushModalOpen, setPushModalOpen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState("");

  useEffect(() => {
    const title = ROUTE_TITLES[loc.pathname] || (loc.pathname.startsWith("/students/") ? "Student Profile" : "Campus Portal");
    document.title = `${title} · CAMPORA`;
  }, [loc.pathname]);
  
  // Collapsible sidebar state with localStorage persistence
  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem("campora_sidebar") === "collapsed" || localStorage.getItem("uniconnect_sidebar") === "collapsed";
  });

  // Dark/Light Theme state with localStorage persistence
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("campora_theme") || localStorage.getItem("uniconnect_theme") || "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("campora_theme", theme);
  }, [theme]);

  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("campora_sidebar", next ? "collapsed" : "expanded");
  };

  const toggleTheme = () => {
    setTheme(theme === "light" ? "dark" : "light");
  };

  const staff = ["admin", "teacher", "hod"].includes(user.role);
  const alerts = useLoad(() => (staff ? api.alerts() : Promise.resolve([])), [staff]);
  const pushStatus = useLoad(() => (staff ? api.pushStatus() : Promise.resolve(null)), [staff]);
  const unread = (alerts.data || []).filter((a) => !a.is_read).length;

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushMsg("");
    try {
      const res = await enablePushNotifications({ api });
      if (res.ok) {
        toast("External push notifications enabled");
        pushStatus.reload();
      } else {
        setPushMsg(res.message || "Could not enable push notifications.");
      }
    } catch (e) {
      setPushMsg(e.message || "Failed to enable push notifications.");
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    setPushMsg("");
    try {
      await disablePushNotifications({ api });
      toast("External push notifications disabled");
      pushStatus.reload();
    } catch (e) {
      setPushMsg(e.message || "Failed to disable push notifications.");
    } finally {
      setPushBusy(false);
    }
  };

  const logout = () => {
    session.clear();
    nav("/login");
  };

  const markOneRead = async (e, id) => {
    e.stopPropagation();
    await api.readAlert(id);
    alerts.reload();
  };

  const markRead = async () => {
    await api.readAlerts();
    alerts.reload();
  };

  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      {/* Sidebar */}
      <aside className="side">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <NavLink to="/" className="brand">
            <CamporaLogo size={34} />
            <div className="brand-text">
              <b>CAMPORA</b>
              <span>Intelligent Campus ERP</span>
            </div>
          </NavLink>
        </div>

        <button
          className="sidebar-toggle-btn"
          onClick={toggleSidebar}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>

        <nav>
          {user.role === "student" && (
            <>
              {/* ── MY ACADEMIC DESK ───────────────────────── */}
              <div className="nav-group-title">My Academic Desk</div>
              <NavLink to="/" end title="Student Dashboard">
                <GraduationCap size={18} />
                <span>Dashboard</span>
              </NavLink>
              <NavLink to="/?tab=attendance" title="My Attendance">
                <UserCheck size={18} />
                <span>Attendance</span>
              </NavLink>
              <NavLink to="/?tab=results" title="Academic Results">
                <ClipboardCheck size={18} />
                <span>Results</span>
              </NavLink>
              <NavLink to="/?tab=timetable" title="Class Timetable">
                <Calendar size={18} />
                <span>Timetable</span>
              </NavLink>
              <NavLink to="/?tab=assignments" title="Assignments">
                <FileText size={18} />
                <span>Assignments</span>
              </NavLink>
              <NavLink to="/?tab=materials" title="Study Materials">
                <BookMarked size={18} />
                <span>Study Materials</span>
              </NavLink>

              {/* ── STUDENT SERVICES ───────────────────────── */}
              <div className="nav-group-title">Student Services</div>
              <NavLink to="/id-card" title="Digital ID Card">
                <CreditCard size={18} />
                <span>Digital ID Card</span>
              </NavLink>
              <NavLink to="/scanner" title="ID Scanner / Verify">
                <ScanLine size={18} />
                <span>ID Scanner</span>
              </NavLink>
              <NavLink to="/?tab=fees" title="Fee Records">
                <CreditCard size={18} />
                <span>Fees</span>
              </NavLink>
              <NavLink to="/?tab=exams" title="Admit Card & Exams">
                <BookOpen size={18} />
                <span>Examinations</span>
              </NavLink>
              <NavLink to="/?tab=leaves" title="Leave & Grievance">
                <MessageSquare size={18} />
                <span>Leave & Grievance</span>
              </NavLink>
              <NavLink to="/?tab=placements" title="Library & Placements">
                <Library size={18} />
                <span>Library & Placements</span>
              </NavLink>

              {/* ── UNIVERSITY ─────────────────────────────── */}
              <div className="nav-group-title">University</div>
              <NavLink to="/?tab=notices" title="Notices & Announcements">
                <Megaphone size={18} />
                <span>Notices</span>
              </NavLink>
              <NavLink to="/?tab=events" title="Campus Events">
                <MapPin size={18} />
                <span>Campus Events</span>
              </NavLink>
              <NavLink to="/calculator" title="At-Risk Self Check">
                <Calculator size={18} />
                <span>At-Risk Self-Check</span>
              </NavLink>
              <button
                className="nav-ai-btn"
                onClick={() => setAiOpen(true)}
                title="Open AI Assistant"
              >
                <Sparkles size={18} />
                <span>AI Assistant</span>
              </button>
            </>
          )}

          {user.role === "teacher" && (
            <>
              <div className="nav-group-title">Faculty Workspace</div>
              <NavLink to="/" end title="Faculty Portal">
                <BookOpen size={18} />
                <span>Teacher Portal</span>
              </NavLink>
              <NavLink to="/dashboard" title="Class Risk Dashboard">
                <LayoutDashboard size={18} />
                <span>Risk Dashboard</span>
              </NavLink>
              <NavLink to="/students" title="Students Directory">
                <Users size={18} />
                <span>Students</span>
              </NavLink>
              <NavLink to="/alerts" title="Early Risk Alerts">
                <Bell size={18} />
                <span>Alerts</span>
              </NavLink>
              <NavLink to="/interventions" title="Interventions Log">
                <ClipboardList size={18} />
                <span>Interventions</span>
              </NavLink>
              <NavLink to="/upload" title="Upload Class Data">
                <UploadCloud size={18} />
                <span>Upload Data</span>
              </NavLink>
              <NavLink to="/model" title="ML Model Diagnostics">
                <BrainCircuit size={18} />
                <span>Model Diagnostics</span>
              </NavLink>
              <NavLink to="/calculator" title="Self-Check Calculator">
                <Calculator size={18} />
                <span>Self-Check</span>
              </NavLink>
            </>
          )}

          {user.role === "hod" && (
            <>
              <div className="nav-group-title">HOD Department</div>
              <NavLink to="/" end title="HOD Department Console">
                <Shield size={18} />
                <span>HOD Portal</span>
              </NavLink>
              <NavLink to="/dashboard" title="Department Risk Dashboard">
                <LayoutDashboard size={18} />
                <span>Risk Dashboard</span>
              </NavLink>
              <NavLink to="/students" title="Department Students">
                <Users size={18} />
                <span>Students</span>
              </NavLink>
              <NavLink to="/alerts" title="Early Risk Alerts">
                <Bell size={18} />
                <span>Alerts</span>
              </NavLink>
              <NavLink to="/interventions" title="Department Interventions">
                <ClipboardList size={18} />
                <span>Interventions</span>
              </NavLink>
              <NavLink to="/upload" title="Upload Department Data">
                <UploadCloud size={18} />
                <span>Upload Data</span>
              </NavLink>
              <NavLink to="/model" title="ML Model Diagnostics">
                <BrainCircuit size={18} />
                <span>Model Diagnostics</span>
              </NavLink>
              <NavLink to="/calculator" title="Self-Check Calculator">
                <Calculator size={18} />
                <span>Self-Check</span>
              </NavLink>
            </>
          )}

          {user.role === "admin" && (
            <>
              <div className="nav-group-title">University Admin</div>
              <NavLink to="/admin" title="Admin Control Center">
                <Shield size={18} />
                <span>Admin Central</span>
              </NavLink>
              <NavLink to="/dashboard" title="University Health & ML">
                <LayoutDashboard size={18} />
                <span>Risk Dashboard</span>
              </NavLink>
              <NavLink to="/teacher-portal" title="Faculty View">
                <BookOpen size={18} />
                <span>Teacher Portal</span>
              </NavLink>
              <NavLink to="/students" title="Student Directory">
                <Users size={18} />
                <span>Students</span>
              </NavLink>
              <NavLink to="/alerts" title="Early Risk Alerts">
                <Bell size={18} />
                <span>Alerts</span>
              </NavLink>
              <NavLink to="/interventions" title="Interventions Log">
                <ClipboardList size={18} />
                <span>Interventions</span>
              </NavLink>
              <NavLink to="/upload" title="Upload Data">
                <UploadCloud size={18} />
                <span>Upload Data</span>
              </NavLink>
              <NavLink to="/model" title="ML Model Diagnostics">
                <BrainCircuit size={18} />
                <span>Model Diagnostics</span>
              </NavLink>
              <NavLink to="/calculator" title="Self-Check Calculator">
                <Calculator size={18} />
                <span>Self-Check</span>
              </NavLink>
            </>
          )}
        </nav>

        {/* Sidebar Footer */}
        <div className="side-foot">
          <div className="who">
            <div className="avatar">
              {user.name.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("")}
            </div>
            <div>
              <b>{user.name}</b>
              <span>{user.role}</span>
            </div>
          </div>
          <button className="icon-btn" onClick={logout} title="Log out" aria-label="Log out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <div className="topbar-title">
              <span style={{ color: "var(--brand)", fontWeight: 800, letterSpacing: "-0.02em" }}>CAMPORA</span>
              <span className="muted" style={{ fontWeight: 400 }}>·</span>
              <span style={{ fontSize: 13.5, color: "var(--muted)" }}>
                {user.role === "student"
                  ? "Student Workspace"
                  : user.role === "teacher"
                  ? "Faculty Console"
                  : user.role === "hod"
                  ? "HOD Department Console"
                  : user.role === "parent"
                  ? "Parent Portal"
                  : "Enterprise Administration"}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            {/* AI Assistant Pill Button */}
            <button className="ai-pill-btn" onClick={() => setAiOpen(true)}>
              <Sparkles size={15} />
              <span>AI Assistant</span>
            </button>

            {/* Dark / Light Mode Toggle */}
            <button
              className="icon-btn"
              onClick={toggleTheme}
              title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            </button>

            {/* Notification Settings for Staff */}
            {staff && (
              <button
                className="icon-btn"
                onClick={() => { setPushMsg(""); setPushModalOpen(true); }}
                title="Notification Settings"
                aria-label="Notification Settings"
              >
                <Settings size={18} />
              </button>
            )}

            {/* Notifications Popover for Staff */}
            {staff && (
              <div className="bell-wrap">
                <button
                  className="icon-btn"
                  onClick={() => setOpenAlerts(!openAlerts)}
                  aria-label={`Alerts, ${unread} unread`}
                >
                  <Bell size={18} />
                  {unread > 0 && <em className="dot">{unread > 99 ? "99+" : unread}</em>}
                </button>
                {openAlerts && (
                  <div className="popover" role="dialog" aria-label="Early alerts">
                    <div className="pop-head">
                      <b>Early Risk Alerts</b>
                      <div style={{ display: "flex", gap: 10 }}>
                        <button className="link" onClick={() => { setOpenAlerts(false); setPushMsg(""); setPushModalOpen(true); }}>
                          Settings
                        </button>
                        {unread > 0 && <button className="link" onClick={markRead}>Mark all read</button>}
                      </div>
                    </div>
                    <div className="pop-list">
                      {(alerts.data || []).length === 0 && (
                        <p className="muted pad">No alerts yet. They appear when a student turns High risk.</p>
                      )}
                      {(alerts.data || []).slice(0, 12).map((a) => (
                        <div
                          key={a.id}
                          className={`alert-row ${a.is_read ? "" : "unread"}`}
                          style={{ cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}
                          onClick={() => { setOpenAlerts(false); nav(`/students/${a.student_id}`); }}
                        >
                          <div>
                            <span>{a.message}</span>
                            <small style={{ display: "block" }}>Week {a.week}</small>
                          </div>
                          {!a.is_read && (
                            <button
                              type="button"
                              className="link"
                              style={{ flexShrink: 0, fontSize: 11 }}
                              onClick={(e) => markOneRead(e, a.id)}
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      ))}
                      <div style={{ padding: "8px 12px", borderTop: "1px solid var(--border)", textAlign: "center" }}>
                        <button
                          type="button"
                          className="link"
                          onClick={() => { setOpenAlerts(false); nav("/alerts"); }}
                        >
                          View all alerts &rarr;
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <div className="content">
          <Outlet />
        </div>
      </main>

      {/* Global AI Assistant Drawer */}
      <AiAssistant open={aiOpen} onClose={() => setAiOpen(false)} user={user} />

      {/* External Push Notification Settings Modal */}
      {staff && pushModalOpen && (
        <div className="modal-overlay" onClick={() => setPushModalOpen(false)}>
          <div className="modal-window" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
                <BellRing size={18} /> Notification Settings
              </h3>
              <button className="icon-btn" onClick={() => setPushModalOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              Receive urgent browser push notifications when a student moves to High risk, even when the CAMPORA tab is closed (where supported by your browser and OS).
            </p>
            <div style={{ background: "var(--surface-alt)", padding: 12, borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
              <div><b>Browser support:</b> {isPushSupported() ? "Supported" : "Not supported in this browser"}</div>
              <div><b>Permission:</b> {typeof Notification !== "undefined" ? Notification.permission : "unavailable"}</div>
              <div><b>Server VAPID status:</b> {pushStatus.data?.configured ? "Configured" : "Not configured"}</div>
              <div><b>Subscription status:</b> {pushStatus.data?.subscribed ? `Enabled (${pushStatus.data.subscription_count} active)` : "Disabled"}</div>
            </div>
            {pushMsg && <div className="form-error" role="alert" style={{ marginBottom: 12 }}>{pushMsg}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn" onClick={() => setPushModalOpen(false)}>Close</button>
              {pushStatus.data?.subscribed ? (
                <button type="button" className="btn" disabled={pushBusy} onClick={handleDisablePush}>
                  {pushBusy ? "Disabling…" : "Disable Notifications"}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  disabled={pushBusy || !isPushSupported()}
                  onClick={handleEnablePush}
                >
                  {pushBusy ? "Enabling…" : "Enable Notifications"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
