import { useNavigate } from "react-router-dom";
import {
  PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area,
  XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Legend,
} from "recharts";
import { api } from "../api";
import { Card, PageHead, Loading, ErrorBox, LevelBadge, RiskBar, LEVEL_COLOR, useLoad, pct, Empty } from "../components/ui";

export default function HodPortal() {
  const { data, error, loading, reload } = useLoad(() => api.hodOverview());
  const nav = useNavigate();

  if (loading) return <Loading label="Loading department analytics…" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data || !data.total_students) {
    return (
      <Empty
        title="No department records yet"
        hint="Upload student data for your department to view risk analytics."
      >
        <button className="btn primary" onClick={() => nav("/upload")}>Upload data</button>
      </Empty>
    );
  }

  const rc = data.risk_counts || { High: 0, Moderate: 0, Low: 0 };
  const totalScored = rc.High + rc.Moderate + rc.Low;
  const donut = ["High", "Moderate", "Low"].map((k) => ({ name: k, value: rc[k] || 0 }));

  const kpis = [
    { label: "Department Students", value: data.total_students, tone: "ink", sub: `${data.department} Branch` },
    { label: "High Risk", value: rc.High, tone: "High", sub: totalScored ? `${pct(rc.High / totalScored)} of scored` : "—" },
    { label: "Moderate Risk", value: rc.Moderate, tone: "Moderate", sub: totalScored ? `${pct(rc.Moderate / totalScored)} of scored` : "—" },
    { label: "Avg Risk Score", value: pct(data.avg_risk || 0), tone: "ink", sub: `${data.open_interventions || 0} open interventions` },
    { label: "Unread Alerts", value: data.unread_alerts || 0, tone: data.unread_alerts ? "High" : "ink", sub: `${data.pending_leaves || 0} pending leaves` },
  ];

  return (
    <>
      <PageHead
        title={`${data.department} Department — HOD Portal`}
        subtitle={`Department-scoped risk analytics, early alerts & faculty overview`}
      >
        <button className="btn" onClick={() => nav("/alerts")}>View Alerts</button>
        <button className="btn primary" onClick={() => nav("/students")}>Department Students</button>
      </PageHead>

      <div className="kpis">
        {kpis.map((k) => (
          <div className="kpi" key={k.label} style={{ "--tone": LEVEL_COLOR[k.tone] || "var(--ink)" }}>
            <span>{k.label}</span>
            <b>{k.value}</b>
            {k.sub && <small>{k.sub}</small>}
          </div>
        ))}
      </div>

      <div className="grid g-2-3">
        <Card title="Department Risk Split" subtitle={`${data.department} latest predictions`}>
          <div className="chart h260">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={donut} dataKey="value" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
                  {donut.map((d) => <Cell key={d.name} fill={LEVEL_COLOR[d.name]} />)}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Weekly Department Risk Trend" subtitle="Students per risk tier, week by week">
          {data.weekly_trend && data.weekly_trend.length > 0 ? (
            <div className="chart h260">
              <ResponsiveContainer>
                <AreaChart data={data.weekly_trend} margin={{ left: -18, right: 8, top: 8 }}>
                  <CartesianGrid vertical={false} stroke="#E6EAF0" />
                  <XAxis dataKey="week" tickFormatter={(w) => `W${w}`} tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} />
                  <Tooltip labelFormatter={(w) => `Week ${w}`} />
                  <Area type="monotone" dataKey="Low" stackId="1" stroke={LEVEL_COLOR.Low} fill={LEVEL_COLOR.Low} fillOpacity={0.85} />
                  <Area type="monotone" dataKey="Moderate" stackId="1" stroke={LEVEL_COLOR.Moderate} fill={LEVEL_COLOR.Moderate} fillOpacity={0.85} />
                  <Area type="monotone" dataKey="High" stackId="1" stroke={LEVEL_COLOR.High} fill={LEVEL_COLOR.High} fillOpacity={0.9} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title="No weekly trend data" hint="Weekly predictions appear from week 4 onwards." />
          )}
        </Card>
      </div>

      <div className="grid g-2">
        <Card title="Top Department Risk Drivers" subtitle="Most frequent SHAP drivers among Moderate & High risk students">
          {data.top_drivers && data.top_drivers.length > 0 ? (
            <div className="chart h240">
              <ResponsiveContainer>
                <BarChart data={data.top_drivers} layout="vertical" margin={{ left: 24, right: 12, top: 8 }}>
                  <CartesianGrid horizontal={false} stroke="#E6EAF0" />
                  <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} />
                  <YAxis type="category" dataKey="label" width={130} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" fill="#D64545" radius={[0, 6, 6, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title="No elevated risk drivers" hint="No Moderate or High risk drivers in this department yet." />
          )}
        </Card>

        <Card title="Department Subjects & Faculty" subtitle={`${(data.subjects || []).length} courses · ${(data.faculty || []).length} faculty`}>
          {data.subjects && data.subjects.length > 0 ? (
            <div className="table-wrap" style={{ maxHeight: 240, overflowY: "auto" }}>
              <table className="table">
                <thead>
                  <tr><th>Code</th><th>Subject</th><th>Sem</th><th>Faculty</th></tr>
                </thead>
                <tbody>
                  {data.subjects.map((s) => (
                    <tr key={s.code}>
                      <td><code>{s.code}</code></td>
                      <td>{s.name}</td>
                      <td>Sem {s.semester}</td>
                      <td>{s.faculty || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No subjects found" hint="No subjects registered for this department." />
          )}
        </Card>
      </div>

      <Card
        title="Department High-Risk Watchlist"
        subtitle="Students requiring immediate early intervention"
        action={<button className="link" onClick={() => nav("/interventions")}>Manage Interventions</button>}
      >
        {data.watchlist && data.watchlist.length > 0 ? (
          <div className="table-wrap">
            <table className="table clickable">
              <thead>
                <tr><th>Student</th><th>Semester</th><th>Risk</th><th>Level</th><th>Main Driver</th></tr>
              </thead>
              <tbody>
                {data.watchlist.map((s) => (
                  <tr key={s.student_id} onClick={() => nav(`/students/${s.student_id}`)}>
                    <td><b>{s.name}</b><small>{s.student_id}</small></td>
                    <td>Sem {s.semester}</td>
                    <td><RiskBar score={s.risk_score} level={s.level} /></td>
                    <td><LevelBadge level={s.level} /></td>
                    <td>{s.top_driver || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No High-risk students" hint="All tracked students in this department are currently Low or Moderate risk." />
        )}
      </Card>
    </>
  );
}
