import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { session } from "./api";
import Layout from "./components/Layout";
import { ToastProvider, Loading } from "./components/ui";
import Login from "./pages/Login";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Students = lazy(() => import("./pages/Students"));
const StudentDetail = lazy(() => import("./pages/StudentDetail"));
const Upload = lazy(() => import("./pages/Upload"));
const Interventions = lazy(() => import("./pages/Interventions"));
const ModelPage = lazy(() => import("./pages/ModelPage"));
const Admin = lazy(() => import("./pages/Admin"));
const RiskCalculator = lazy(() => import("./pages/RiskCalculator"));
const StudentPortal = lazy(() => import("./pages/StudentPortal"));
const TeacherPortal = lazy(() => import("./pages/TeacherPortal"));
const HodPortal = lazy(() => import("./pages/HodPortal"));
const Alerts = lazy(() => import("./pages/Alerts"));
const DigitalIdCardPage = lazy(() => import("./pages/DigitalIdCardPage"));
const IdScanner = lazy(() => import("./pages/IdScanner"));

function Guard({ roles, children }) {
  const s = session.get();
  const loc = useLocation();
  if (!s) {
    const next = encodeURIComponent(loc.pathname + loc.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (roles && !roles.includes(s.role)) return <Navigate to="/" replace />;
  return children;
}

function Home() {
  const s = session.get();
  if (!s) return <Navigate to="/login" replace />;
  if (s.role === "student") {
    return <StudentPortal selfId={s.student_id} />;
  }
  if (s.role === "teacher") {
    return <TeacherPortal />;
  }
  if (s.role === "hod") {
    return <HodPortal />;
  }
  if (s.role === "parent") {
    return (
      <div className="card" style={{ maxWidth: 560, margin: "40px auto" }}>
        <h3>Parent Portal</h3>
        <p className="muted">
          Parent accounts are restricted to verified linked students via dedicated parent APIs.
        </p>
      </div>
    );
  }
  // Admin default home
  return <Admin />;
}

function Shell() {
  const s = session.get();
  const loc = useLocation();
  if (!s) {
    const next = encodeURIComponent(loc.pathname + loc.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Layout user={{ name: s.name, role: s.role }} />;
}

export default function App() {
  return (
    <ToastProvider>
      <Suspense fallback={<Loading label="Loading page…" />}>
        <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/check" element={<RiskCalculator />} />
        <Route element={<Shell />}>
          <Route path="/" element={<Home />} />
          <Route path="/calculator" element={<RiskCalculator />} />
          <Route path="/student-portal" element={<Guard roles={["student", "admin"]}><StudentPortal /></Guard>} />
          <Route path="/teacher-portal" element={<Guard roles={["teacher", "admin"]}><TeacherPortal /></Guard>} />
          <Route path="/hod-portal" element={<Guard roles={["hod", "admin"]}><HodPortal /></Guard>} />
          <Route path="/dashboard" element={<Guard roles={["admin", "teacher", "hod"]}><Dashboard /></Guard>} />
          <Route path="/students" element={<Guard roles={["admin", "teacher", "hod"]}><Students /></Guard>} />
          <Route path="/students/:id" element={<Guard roles={["admin", "teacher", "hod"]}><StudentDetail /></Guard>} />
          <Route path="/alerts" element={<Guard roles={["admin", "teacher", "hod"]}><Alerts /></Guard>} />
          <Route path="/upload" element={<Guard roles={["admin", "teacher", "hod"]}><Upload /></Guard>} />
          <Route path="/interventions" element={<Guard roles={["admin", "teacher", "hod"]}><Interventions /></Guard>} />
          <Route path="/model" element={<Guard roles={["admin", "teacher", "hod"]}><ModelPage /></Guard>} />
          <Route path="/admin" element={<Guard roles={["admin"]}><Admin /></Guard>} />
          <Route path="/id-card" element={<Guard roles={["student", "admin", "teacher", "hod"]}><DigitalIdCardPage /></Guard>} />
          <Route path="/scanner" element={<Guard roles={["student", "admin", "teacher", "hod"]}><IdScanner /></Guard>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ToastProvider>
  );
}
