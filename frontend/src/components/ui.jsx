import { useEffect, useState, createContext, useContext, useCallback } from "react";
import { AlertTriangle, X } from "lucide-react";

export const LEVEL_COLOR = { High: "#DC2626", Moderate: "#D97706", Low: "#16A34A" };

export function LevelBadge({ level }) {
  const normalized = (level || "Low").toLowerCase();
  return <span className={`badge badge-${normalized}`}><i />{level}</span>;
}

export function RiskBar({ score, level }) {
  return (
    <div className="riskbar" title={`${Math.round(score * 100)}% risk`}>
      <div className="riskbar-track">
        <div style={{ width: `${Math.max(4, score * 100)}%`, background: LEVEL_COLOR[level] || LEVEL_COLOR.Low }} />
      </div>
      <span>{Math.round(score * 100)}%</span>
    </div>
  );
}

export function Card({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export function Loading({ label = "Loading CAMPORA workspace…" }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ title, hint, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {children}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="errorbox" role="alert">
      <strong>Could not load this view</strong>
      <p>{message}</p>
      {onRetry && <button className="btn primary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title = "Confirm Action",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;
  return (
    <div className="modal-overlay" onClick={onCancel} role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="modal-window" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: danger ? "var(--high-soft)" : "var(--brand-soft)",
                color: danger ? "var(--high)" : "var(--brand)",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={20} />
            </div>
            <h3 id="confirm-title" style={{ margin: 0, fontSize: 17 }}>{title}</h3>
          </div>
          <button className="icon-btn" onClick={onCancel} aria-label="Close confirmation">
            <X size={18} />
          </button>
        </div>
        <p style={{ color: "var(--ink-secondary)", fontSize: 14, lineHeight: 1.55, marginBottom: 22 }}>
          {message}
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? "danger" : "primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Processing…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* tiny data hook */
export function useLoad(fn, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const run = useCallback(() => {
    set((s) => ({ ...s, loading: true, error: null }));
    fn()
      .then((data) => set({ data, error: null, loading: false }))
      .catch((e) => set({ data: null, error: e.message, loading: false }));
  }, deps); // eslint-disable-line
  useEffect(run, [run]);
  return { ...state, reload: run };
}

/* toasts - supports both toast(msg, kind) and toast.show(msg, kind) */
const ToastCtx = createContext(Object.assign(() => {}, { show: () => {} }));
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, kind = "ok") => {
    const id = Math.random();
    setItems((a) => [...a, { id, message, kind }]);
    setTimeout(() => setItems((a) => a.filter((x) => x.id !== id)), 3800);
  }, []);
  push.show = push;

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const pct = (x) => `${Math.round(x * 100)}%`;
