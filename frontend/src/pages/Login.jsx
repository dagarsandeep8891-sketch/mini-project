import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Eye, EyeOff, Sparkles, Shield, UserCheck, BookOpen } from "lucide-react";
import { api, session } from "../api";
import CamporaLogo from "../components/CamporaLogo";

const DEMO = [
  { label: "Admin", role: "admin", u: "admin", p: "admin123", icon: Shield },
  { label: "Teacher", role: "teacher", u: "teacher", p: "teacher123", icon: BookOpen },
  { label: "Student", role: "student", u: "student1", p: "student123", icon: UserCheck },
];

export default function Login() {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Sign In · CAMPORA";
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const r = await api.login(u, p);
      session.set(r);
      const rawNext = searchParams.get("next") || "/";
      const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
      nav(safeNext);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (demo) => {
    setU(demo.u);
    setP(demo.p);
  };

  return (
    <div className="login">
      {/* Brand Art Side */}
      <div className="login-art">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
          <CamporaLogo size={46} variant="light" />
          <div>
            <h3 style={{ margin: 0, fontSize: 22, letterSpacing: "-0.02em", fontWeight: 800 }}>CAMPORA</h3>
            <span style={{ fontSize: 12.5, opacity: 0.85, letterSpacing: "0.02em" }}>Intelligent Campus Management System</span>
          </div>
        </div>

        <h1>Enterprise Academic Intelligence & Campus Operations.</h1>
        <p>
          A unified university ERP combining real-time attendance, digital student credentials, academic analytics, and an integrated Machine Learning Early Intervention Engine.
        </p>

        <div className="art-bars" aria-hidden="true">
          {[30, 48, 42, 60, 75, 68, 86, 95].map((h, i) => (
            <i key={i} style={{ height: `${h}%`, opacity: 0.35 + i * 0.08 }} />
          ))}
        </div>

        <small>CAMPORA Enterprise · Intelligent Campus Management System</small>
      </div>

      {/* Form Side */}
      <form className="login-form" onSubmit={submit}>
        <div>
          <h2>Sign In</h2>
          <p className="muted" style={{ marginTop: 4 }}>
            Enter your university credentials to access your dedicated portal.
          </p>
        </div>

        <div>
          <label>Username</label>
          <input
            value={u}
            onChange={(e) => setU(e.target.value)}
            placeholder="e.g. admin, teacher, student1"
            autoComplete="username"
            autoFocus
            required
          />
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <label>Password</label>
            <button
              type="button"
              className="link"
              onClick={() => setShowPass(!showPass)}
              style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}
            >
              {showPass ? <EyeOff size={13} /> : <Eye size={13} />}
              {showPass ? "Hide" : "Show"}
            </button>
          </div>
          <input
            type={showPass ? "text" : "password"}
            value={p}
            onChange={(e) => setP(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>

        {err && <div className="form-error" role="alert">{err}</div>}

        <button className="btn primary wide" disabled={busy}>
          {busy ? "Authenticating…" : "Sign In to CAMPORA"}
        </button>

        <div style={{ textAlign: "center", margin: "16px 0 4px" }}>
          <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 10 }}>— or explore without logging in —</div>
          <Link
            to="/check"
            className="btn wide"
            style={{ textDecoration: "none", borderStyle: "dashed", borderColor: "var(--brand)" }}
          >
            <Sparkles size={15} color="var(--brand)" /> Student Self-Check (No Login Needed)
          </Link>
        </div>

        <div className="demo">
          <span>Quick Demo One-Click Fill:</span>
          <div>
            {DEMO.map((d) => {
              const Icon = d.icon;
              return (
                <button
                  type="button"
                  key={d.u}
                  className="chip"
                  onClick={() => fillDemo(d)}
                >
                  <Icon size={14} /> {d.label} ({d.u})
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </div>
  );
}
