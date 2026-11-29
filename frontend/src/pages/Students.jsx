import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, ArrowUp, ArrowDown, Minus } from "lucide-react";
import { api } from "../api";
import { Card, PageHead, Loading, ErrorBox, LevelBadge, RiskBar, useLoad, Empty } from "../components/ui";

export default function Students() {
  const [sp, setSp] = useSearchParams();
  const level = sp.get("level") || "";
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("");
  const nav = useNavigate();
  const { data, error, loading, reload } = useLoad(() => api.students({ level, branch, q }), [level, branch, q]);
  const levels = ["", "High", "Moderate", "Low"];
  const items = useMemo(() => data?.items || [], [data]);

  return (
    <>
      <PageHead title="Students" subtitle="Sorted by risk, highest first. Select a student to see why." />
      <Card>
        <div className="toolbar">
          <div className="search"><Search size={16} /><input placeholder="Search by name or ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" /></div>
          <div className="seg" role="tablist" aria-label="Risk level">
            {levels.map((l) => <button key={l} className={level === l ? "on" : ""} onClick={() => setSp(l ? { level: l } : {})}>{l || "All"}</button>)}
          </div>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Branch">
            <option value="">All branches</option>
            {(data?.branches || []).map((b) => <option key={b}>{b}</option>)}
          </select>
          <span className="muted count">{items.length} students</span>
        </div>
        {loading && !data ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : items.length === 0 ? (
          <Empty title="No students match these filters" hint="Try clearing the search or choosing All." />
        ) : (
          <div className="table-wrap">
            <table className="table clickable">
              <thead><tr><th>Student</th><th>Branch</th><th>Sem</th><th>Risk</th><th>Level</th><th>Change</th><th>Main reason</th></tr></thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.student_id} onClick={() => nav(`/students/${s.student_id}`)} className={`row-${s.level.toLowerCase()}`}>
                    <td><b>{s.name}</b><small>{s.student_id}</small></td><td>{s.branch}</td><td>{s.semester}</td>
                    <td><RiskBar score={s.risk_score} level={s.level} /></td><td><LevelBadge level={s.level} /></td>
                    <td><Change v={s.change} /></td><td>{s.top_driver}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Change({ v }) {
  const p = Math.round(v * 100);
  if (Math.abs(p) < 2) return <span className="chg flat"><Minus size={14} />steady</span>;
  return p > 0 ? <span className="chg up"><ArrowUp size={14} />+{p} pts</span> : <span className="chg down"><ArrowDown size={14} />{p} pts</span>;
}
