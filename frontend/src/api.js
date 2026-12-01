const KEY = "eie_session";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export const session = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  set(v) { localStorage.setItem(KEY, JSON.stringify(v)); },
  clear() { localStorage.removeItem(KEY); },
};

async function request(path, { method = "GET", body, form } = {}) {
  const s = session.get();
  const headers = {};
  if (s?.token) headers.Authorization = `Bearer ${s.token}`;
  if (body) headers["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  } catch {
    throw new Error("Cannot reach the server. Make sure the backend is running on port 8000.");
  }
  if (res.status === 401 && path !== "/auth/login") {
    session.clear();
    window.location.href = "/login";
    throw new Error("Session expired");
  }
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* plain text */ }
  if (!res.ok) throw new Error(typeof data === "object" && data?.detail ? (Array.isArray(data.detail) ? data.detail[0].msg : data.detail) : "Something went wrong");
  return data;
}

export const api = {
  login: (username, password) => request("/auth/login", { method: "POST", body: { username, password } }),
  summary: () => request("/summary"),
  students: (params = {}) => request(`/students?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  student: (id) => request(`/students/${id}`),
  upload: (file) => { const f = new FormData(); f.append("file", file); return request("/upload", { method: "POST", form: f }); },
  predict: () => request("/predict", { method: "POST" }),
  predictIndividual: (data) => request("/predict/individual", { method: "POST", body: data }),
  template: () => request("/template.csv"),
  interventions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return request(`/interventions${qs.toString() ? `?${qs}` : ""}`);
  },
  addIntervention: (student_id, action, extra = {}) => request("/interventions", { method: "POST", body: { student_id, action, ...extra } }),
  updateIntervention: (id, body) => request(`/interventions/${id}`, { method: "PATCH", body }),
  interventionAnalytics: () => request("/interventions/analytics"),
  interventionAssignees: () => request("/interventions/assignees"),
  alerts: (unreadOnly = false) => request(`/alerts${unreadOnly ? "?unread_only=true" : ""}`),
  readAlert: (id) => request(`/alerts/${id}/read`, { method: "PATCH" }),
  acknowledgeAlert: (id) => request(`/alerts/${id}/acknowledge`, { method: "POST" }),
  readAlerts: () => request("/alerts/read-all", { method: "POST" }),
  pushVapidKey: () => request("/push/vapid-public-key"),
  pushStatus: () => request("/push/status"),
  pushSubscribe: (body) => request("/push/subscribe", { method: "POST", body }),
  pushUnsubscribe: (body = {}) => request("/push/subscribe", { method: "DELETE", body }),
  hodOverview: (department) => request(`/hod/overview${department ? `?department=${encodeURIComponent(department)}` : ""}`),
  metrics: () => request("/model/metrics"),
  retrain: () => request("/model/retrain", { method: "POST" }),
  users: () => request("/users"),
  addUser: (body) => request("/users", { method: "POST", body }),
  audit: () => request("/audit"),

  // CAMPORA Student Portal
  studentDashboard: (sid) => request(`/student/dashboard${sid ? `?student_id=${sid}` : ""}`),
  applyLeave: (body) => request("/student/leaves", { method: "POST", body }),
  submitComplaint: (body) => request("/student/complaints", { method: "POST", body }),
  submitAssignment: (id, body) => request(`/student/assignments/${id}/submit`, { method: "POST", body }),
  payFee: (body) => request("/student/fees/pay", { method: "POST", body }),
  studyMaterials: (subject) => request(`/student/study-materials${subject ? `?subject_code=${subject}` : ""}`),

  // CAMPORA Teacher Portal
  teacherDashboard: () => request("/teacher/dashboard"),
  classStudents: (code) => request(`/teacher/classes/${code}/students`),
  markAttendance: (body) => request("/teacher/attendance/mark", { method: "POST", body }),
  createAssignment: (body) => request("/teacher/assignments", { method: "POST", body }),
  assignmentSubmissions: (id) => request(`/teacher/assignments/${id}/submissions`),
  gradeSubmission: (id, body) => request(`/teacher/assignments/submissions/${id}/grade`, { method: "POST", body }),
  uploadStudyMaterial: (body) => request("/teacher/study-materials", { method: "POST", body }),
  teacherLeaves: () => request("/teacher/leaves"),
  reviewLeave: (id, body) => request(`/teacher/leaves/${id}/review`, { method: "POST", body }),

  // CAMPORA Admin Portal
  adminOverview: () => request("/admin/overview"),
  adminCourses: () => request("/admin/courses"),
  createCourse: (body) => request("/admin/courses", { method: "POST", body }),
  deleteCourse: (code) => request(`/admin/courses/${code}`, { method: "DELETE" }),
  adminFeeLedger: () => request("/admin/fees/ledger"),
  adminComplaints: () => request("/admin/complaints"),
  resolveComplaint: (id, body) => request(`/admin/complaints/${id}/resolve`, { method: "POST", body }),
  createNotice: (body) => request("/notices", { method: "POST", body }),
  notices: () => request("/notices"),

  // CAMPORA AI Assistant
  aiChat: (message) => request("/ai/chat", { method: "POST", body: { message } }),

  // CAMPORA ID Verification
  verifyId: (body) => request("/id/verify", { method: "POST", body }),
};

