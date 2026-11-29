import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Legend } from "recharts";
import { Play } from "lucide-react";
import { api } from "../api";
import { Card, PageHead, Loading, ErrorBox, LevelBadge, RiskBar, LEVEL_COLOR, useLoad, useToast, pct, Empty } from "../components/ui";

export default function Dashboard() {
  const { data, error, loading, reload } = useLoad(api.summary);
  const toast = useToast();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try { const r = await api.predict(); toast(`Scored ${r.predicted} records in ${r.seconds}s`); reload(); }
    catch (e) { toast(e.message, "err"); } finally { setBusy(false); }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data.total) return <Empty title="No student data yet" hint="Upload a class file to see risk predictions."><button className="btn primary" onClick={() => nav("/upload")}>Upload data</button></Empty>;

  const donut = ["High", "Moderate", "Low"].map((k) => ({ name: k, value: data.counts[k] }));
  const kpis = [
    { label: "Students tracked", value: data.total, tone: "ink" },
    { label: "High risk", value: data.counts.High, tone: "High", sub: pct(data.counts.High / data.total) + " of class" },
    { label: "Moderate risk", value: data.counts.Moderate, tone: "Moderate", sub: pct(data.counts.Moderate / data.total) + " of class" },
    { label: "Low risk", value: data.counts.Low, tone: "Low", sub: pct(data.counts.Low / data.total) + " of class" },
    { label: "Average risk score", value: pct(data.avg_risk), tone: "ink", sub: `${data.open_interventions} open interventions` },
  ];

  return (
    <>
      <PageHead title="Dashboard" subtitle={`Latest data: week ${data.week} · ${data.total} students`}>
        <button className="btn primary" onClick={run} disabled={busy}><Play size={16} />{busy ? "Scoring…" : "Run prediction"}</button>
      </PageHead>

      <div className="kpis">
        {kpis.map((k) => (
          <div className="kpi" key={k.label} style={{ "--tone": LEVEL_COLOR[k.tone] || "var(--ink)" }}>
            <span>{k.label}</span><b>{k.value}</b>{k.sub && <small>{k.sub}</small>}
          </div>
        ))}
      </div>

      <div className="grid g-2-3">
        <Card title="Risk split" subtitle="Latest week">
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
        <Card title="How the class risk is moving" subtitle="Students per risk level, week by week">
          <div className="chart h260">
            <ResponsiveContainer>
              <AreaChart data={data.trend} margin={{ left: -18, right: 8, top: 8 }}>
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
        </Card>
      </div>

      <div className="grid g-2">
        <Card title="Average risk by branch" subtitle="Higher bars need more attention">
          <div className="chart h240">
            <ResponsiveContainer>
              <BarChart data={data.by_branch.map((b) => ({ ...b, risk: Math.round(b.avg_risk * 100) }))} margin={{ left: 6, top: 8 }}>
                <CartesianGrid vertical={false} stroke="#E6EAF0" />
                <XAxis dataKey="branch" tickLine={false} axisLine={false} />
                <YAxis unit="%" width={54} tickLine={false} axisLine={false} domain={[0, 100]} />
                <Tooltip formatter={(v) => `${v}%`} />
                <Bar dataKey="risk" name="Avg risk" fill="#0E6B7C" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="What is driving the risk" subtitle="Top reason among Moderate and High students">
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
        </Card>
      </div>

      <Card title="Needs attention first" subtitle="Highest-risk students right now" action={<button className="link" onClick={() => nav("/students?level=High")}>See all high-risk</button>}>
        <div className="table-wrap">
          <table className="table clickable">
            <thead><tr><th>Student</th><th>Branch</th><th>Risk</th><th>Level</th><th>Main reason</th></tr></thead>
            <tbody>
              {data.watchlist.map((s) => (
                <tr key={s.student_id} onClick={() => nav(`/students/${s.student_id}`)}>
                  <td><b>{s.name}</b><small>{s.student_id}</small></td><td>{s.branch}</td>
                  <td><RiskBar score={s.risk_score} level={s.level} /></td><td><LevelBadge level={s.level} /></td><td>{s.top_driver}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
