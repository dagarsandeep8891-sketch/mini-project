import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from "recharts";
import { RefreshCw, Info } from "lucide-react";
import { api, session } from "../api";
import { Card, PageHead, Loading, ErrorBox, useLoad, useToast, pct } from "../components/ui";

const NAMES = { attendance_pct: "Attendance", internal_marks: "Internal marks", assignment_completion: "Assignments", quiz_avg: "Quiz average",
  lms_logins: "LMS activity", late_submissions: "Late submissions", prev_gpa: "Previous GPA", backlogs: "Backlogs", study_hours: "Study hours",
  attendance_trend: "Attendance trend", marks_trend: "Marks trend" };

export default function ModelPage() {
  const { data: m, error, loading, reload } = useLoad(api.metrics);
  const [busy, setBusy] = useState(false);
  const [metricTab, setMetricTab] = useState("test"); // "test" | "cv"
  const toast = useToast();
  const admin = session.get().role === "admin";
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const retrain = async () => {
    setBusy(true);
    try { await api.retrain(); toast("Model retrained and all students re-scored"); reload(); }
    catch (e) { toast(e.message, "err"); } finally { setBusy(false); }
  };

  const activeMetrics = (metricTab === "cv" && m.validation) ? m.validation : m.holdout;
  const isCv = metricTab === "cv" && m.validation;

  const cards = [
    { l: "Recall", v: activeMetrics.recall, hint: isCv ? "CV: At-risk caught in training folds" : "Test: At-risk caught on unseen students", target: 0.8 },
    { l: "Precision", v: activeMetrics.precision, hint: isCv ? "CV: Correct flags across folds" : "Test: Flags verified correct" },
    { l: "F1 score", v: activeMetrics.f1, hint: "Balance of Recall & Precision" },
    { l: "ROC-AUC", v: activeMetrics.roc_auc, hint: "Probability ranking power" },
    { l: "Accuracy", v: activeMetrics.accuracy, hint: "Overall accuracy", target: 0.75 },
  ];
  const comp = Object.entries(m.comparison).map(([name, r]) => ({
    name,
    Recall: +(r.recall * 100).toFixed(1),
    F1: +(r.f1 * 100).toFixed(1),
    AUC: +(r.roc_auc * 100).toFixed(1)
  }));
  const imp = m.importance.slice(0, 8).map((i) => ({ name: NAMES[i.feature] || i.feature, value: +(i.importance * 100).toFixed(1) }));
  const cf = activeMetrics.confusion || m.holdout.confusion;

  return (
    <>
      <PageHead title="Model performance" subtitle={`${m.selected} · trained ${m.trained_at} · evaluated on ${m.n_test} unseen student-weeks`}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {m.validation && (
            <div className="seg">
              <button type="button" className={metricTab === "test" ? "on" : ""} onClick={() => setMetricTab("test")}>
                Hold-out Test ({m.n_test} rows)
              </button>
              <button type="button" className={metricTab === "cv" ? "on" : ""} onClick={() => setMetricTab("cv")}>
                5-Fold Cross-Validation
              </button>
            </div>
          )}
          {admin && <button className="btn" onClick={retrain} disabled={busy}><RefreshCw size={16} className={busy ? "spin" : ""} />{busy ? "Retraining…" : "Retrain model"}</button>}
        </div>
      </PageHead>

      <div className="note"><Info size={18} /><p>The model is trained on <b>simulated</b> weekly student data, because real institutional records are private. Scores verify that the ML pipeline and SHAP explainers work properly. Train with your institution’s anonymised CSV before deploying for actual academic decisions.</p></div>


      <div className="kpis">
        {cards.map((c) => (
          <div className="kpi" key={c.l} style={{ "--tone": c.target ? (c.v >= c.target ? "#2F9E6B" : "#E0A100") : "var(--ink)" }}>
            <span>{c.l}</span><b>{pct(c.v)}</b><small>{c.hint}{c.target ? ` · target ${pct(c.target)}` : ""}</small>
          </div>
        ))}
      </div>

      <div className="grid g-2">
        <Card title="Models compared" subtitle="Same hold-out students for every model">
          <div className="chart h260"><ResponsiveContainer><BarChart data={comp} margin={{ left: 6, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#E6EAF0" /><XAxis dataKey="name" interval={0} tickLine={false} axisLine={false} /><YAxis domain={[50, 100]} unit="%" width={54} tickLine={false} axisLine={false} />
            <Tooltip formatter={(v) => `${v}%`} /><Legend iconType="circle" />
            <Bar dataKey="Recall" fill="#D64545" radius={[4, 4, 0, 0]} maxBarSize={22} /><Bar dataKey="F1" fill="#0E6B7C" radius={[4, 4, 0, 0]} maxBarSize={22} /><Bar dataKey="AUC" fill="#8A97A8" radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart></ResponsiveContainer></div>
        </Card>
        <Card title="What the model relies on" subtitle="Share of importance by factor">
          <div className="chart h260"><ResponsiveContainer><BarChart data={imp} layout="vertical" margin={{ left: 30, right: 10, top: 8 }}>
            <CartesianGrid horizontal={false} stroke="#E6EAF0" /><XAxis type="number" unit="%" tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false} />
            <Tooltip formatter={(v) => `${v}%`} /><Bar dataKey="value" fill="#0E6B7C" radius={[0, 5, 5, 0]} maxBarSize={18} />
          </BarChart></ResponsiveContainer></div>
        </Card>
      </div>

      <div className="grid g-2">
        <Card title="Right and wrong calls" subtitle="Hold-out set, flagged at Moderate risk or higher">
          <div className="confusion">
            <div className="cm good"><b>{cf.tn}</b><span>Correctly cleared</span></div>
            <div className="cm warn"><b>{cf.fp}</b><span>Flagged, but fine</span></div>
            <div className="cm bad"><b>{cf.fn}</b><span>Missed at-risk</span></div>
            <div className="cm good"><b>{cf.tp}</b><span>Correctly flagged</span></div>
          </div>
        </Card>
        <Card title="Fairness check" subtitle="Recall for each branch. Large gaps would mean the model misses some groups.">
          <div className="branch-bars">
            {Object.entries(m.by_branch).map(([b, v]) => (
              <div key={b}><span>{b}</span><div className="track"><div style={{ width: `${v.recall * 100}%` }} /></div><b>{pct(v.recall)}</b></div>
            ))}
          </div>
        </Card>
      </div>

      {m.cv_summary && (
        <Card title="Reproducibility & Cross-Validation Statistics" subtitle="5-Fold Stratified Group Cross-Validation on training data (mean ± std dev)">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>CV Recall</th>
                  <th>CV Precision</th>
                  <th>CV F1-Score</th>
                  <th>CV ROC-AUC</th>
                  <th>Brier Score</th>
                  <th>Tuned Threshold</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(m.cv_summary).map(([name, s]) => (
                  <tr key={name} style={name === m.selected ? { fontWeight: 700, background: "var(--brand-soft)" } : {}}>
                    <td>{name} {name === m.selected ? "(Selected)" : ""}</td>
                    <td>{(s.recall.mean * 100).toFixed(1)}% ± {(s.recall.std * 100).toFixed(1)}%</td>
                    <td>{(s.precision.mean * 100).toFixed(1)}% ± {(s.precision.std * 100).toFixed(1)}%</td>
                    <td>{(s.f1.mean * 100).toFixed(1)}% ± {(s.f1.std * 100).toFixed(1)}%</td>
                    <td>{(s.roc_auc.mean * 100).toFixed(1)}% ± {(s.roc_auc.std * 100).toFixed(1)}%</td>
                    <td>{s.brier_score ? s.brier_score.mean.toFixed(3) : "—"}</td>
                    <td>{m.comparison[name]?.threshold ? m.comparison[name].threshold.toFixed(2) : "0.35"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {m.split_info && (
            <div style={{ marginTop: 12, fontSize: 13, color: "var(--muted)" }}>
              <b>Split Distribution:</b> Train: {m.split_info.train_students} students ({m.split_info.train_rows} rows) · Validation: {m.split_info.val_students} students ({m.split_info.val_rows} rows) · Untouched Test: {m.split_info.test_students} students ({m.split_info.test_rows} rows) · Positive Rate: {(m.split_info.positive_rate * 100).toFixed(1)}%
            </div>
          )}
        </Card>
      )}
    </>
  );
}
