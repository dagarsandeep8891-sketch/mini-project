import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, ReferenceLine, BarChart, Bar, Legend } from "recharts";
import { ArrowLeft, Lightbulb, Check } from "lucide-react";
import { api, session } from "../api";
import { Card, PageHead, Loading, ErrorBox, LevelBadge, LEVEL_COLOR, useLoad, useToast, Empty } from "../components/ui";

const TIPS = {
  attendance_pct: "Aim to attend every class this week; talk to your mentor if something is stopping you.",
  internal_marks: "Ask your teacher for extra practice on the topics you found hard before the next internal test.",
  assignment_completion: "Break assignments into small daily steps and submit each one on time.",
  quiz_avg: "Retry past quizzes and review each mistake; short daily practice helps most.",
  lms_logins: "Log in to the LMS a few times a week to watch lectures and read notes.",
  late_submissions: "Plan deadlines on a calendar and start two days early.",
  prev_gpa: "Revisit foundation topics with a friend or peer mentor.",
  backlogs: "Make a plan with your mentor to clear backlogs one subject at a time.",
  study_hours: "Set a fixed daily study slot, even 30 minutes more each day makes a difference.",
  attendance_trend: "Your attendance has been dropping. Reach out early if you are facing a problem.",
  marks_trend: "Your marks have been dropping. Book a one-to-one session with your teacher.",
};

function Ring({ score, level }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="ring" role="img" aria-label={`Risk score ${Math.round(score * 100)} percent, ${level}`}>
      <svg viewBox="0 0 130 130">
        <circle cx="65" cy="65" r={r} className="ring-bg" />
        <circle cx="65" cy="65" r={r} className="ring-fg" stroke={LEVEL_COLOR[level]} strokeDasharray={`${c * score} ${c}`} />
      </svg>
      <div><b>{Math.round(score * 100)}</b><span>% risk</span></div>
    </div>
  );
}

export default function StudentDetail({ selfId }) {
  const params = useParams();
  const nav = useNavigate();
  const id = selfId || params.id;
  const self = !!selfId;
  const { data, error, loading, reload } = useLoad(() => api.student(id), [id]);
  const toast = useToast();
  const [action, setAction] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const staff = session.get()?.role !== "student";
  const assignees = useLoad(() => (staff ? api.interventionAssignees() : Promise.resolve([])), [staff]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const { profile, prediction, latest, history, interventions, class_avg } = data;
  if (!prediction) return <Empty title="No prediction yet" hint="Predictions start from week 4 of the semester." />;

  const compare = latest ? [
    { name: "Attendance", You: latest.attendance, Class: class_avg.attendance },
    { name: "Marks", You: latest.marks, Class: class_avg.marks },
    { name: "Assignments", You: latest.assignments, Class: class_avg.assignments },
    { name: "Quizzes", You: latest.quiz, Class: class_avg.quiz },
  ] : [];
  const riskSeries = history.filter((h) => h.risk != null).map((h) => ({ week: h.week, risk: Math.round(h.risk * 100) }));

  const add = async (text) => {
    if (!text.trim()) return;
    try {
      await api.addIntervention(id, text.trim(), {
        priority,
        due_date: dueDate || null,
        assigned_to_user_id: assigneeId ? Number(assigneeId) : null,
      });
      setAction("");
      setDueDate("");
      setAssigneeId("");
      toast("Intervention logged");
      reload();
    } catch (e) { toast(e.message, "err"); }
  };
  const mark = async (i, body) => { try { await api.updateIntervention(i.id, body); reload(); } catch (e) { toast(e.message, "err"); } };

  return (
    <>
      {!self && <button className="back" onClick={() => nav(-1)}><ArrowLeft size={16} />Back</button>}
      <div className="hero card" style={{ "--tone": LEVEL_COLOR[prediction.level] }}>
        <Ring score={prediction.risk_score} level={prediction.level} />
        <div className="hero-main">
          <h1>{self ? `Hi ${profile.name.split(" ")[0]}, here is your progress` : profile.name}</h1>
          <p className="muted">{profile.student_id} · {profile.branch} · Semester {profile.semester} · Week {prediction.week}</p>
          <div className="hero-tags"><LevelBadge level={prediction.level} />
            {latest && <><span className="tag">Attendance {latest.attendance}%</span><span className="tag">Internal marks {latest.marks}%</span><span className="tag">Previous GPA {latest.gpa}</span></>}
          </div>
        </div>
      </div>

      <div className="grid g-3-2">
        <Card title={self ? "What affects your result most" : "Why this student is flagged"} subtitle={self ? "The biggest factors, and what you can do" : "Top factors behind the risk score (SHAP)"}>
          {prediction.drivers.length === 0 ? <Empty title="Nothing stands out" hint="No single factor is pushing the risk up. Keep it up." /> : (
            <ol className="drivers">
              {prediction.drivers.map((d, i) => (
                <li key={d.feature}>
                  <div className="d-top">
                    <b>
                      {d.label}
                      {d.fallback && (
                        <span className="tag" style={{ marginLeft: 8, fontSize: 11 }} title={d.note || "Low-confidence secondary indicator"}>
                          Low confidence
                        </span>
                      )}
                    </b>
                    <span className="d-val">{d.value}<small> vs typical {d.typical}</small></span>
                  </div>
                  <div className="d-bar"><div style={{ width: `${Math.min(100, d.impact * 220)}%`, background: i === 0 ? LEVEL_COLOR.High : "#E58A3C" }} /></div>
                  <p><Lightbulb size={14} />{self ? (TIPS[d.feature] || d.action) : d.action}</p>
                  {staff && <button className="link" onClick={() => add(d.action)}>Log this as an intervention</button>}
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="Risk over time" subtitle="Alert threshold at 65%">
          <div className="chart h260">
            <ResponsiveContainer>
              <LineChart data={riskSeries} margin={{ left: 6, right: 10, top: 10 }}>
                <CartesianGrid vertical={false} stroke="#E6EAF0" />
                <XAxis dataKey="week" tickFormatter={(w) => `W${w}`} tickLine={false} axisLine={false} />
                <YAxis unit="%" width={54} domain={[0, 100]} tickLine={false} axisLine={false} />
                <ReferenceLine y={65} stroke={LEVEL_COLOR.High} strokeDasharray="4 4" />
                <ReferenceLine y={35} stroke={LEVEL_COLOR.Moderate} strokeDasharray="4 4" />
                <Tooltip formatter={(v) => `${v}%`} labelFormatter={(w) => `Week ${w}`} />
                <Line type="monotone" dataKey="risk" name="Risk" stroke={LEVEL_COLOR[prediction.level]} strokeWidth={3} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid g-2">
        <Card title="Weekly performance">
          <div className="chart h260">
            <ResponsiveContainer>
              <LineChart data={history} margin={{ left: -14, right: 10, top: 10 }}>
                <CartesianGrid vertical={false} stroke="#E6EAF0" />
                <XAxis dataKey="week" tickFormatter={(w) => `W${w}`} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} />
                <Tooltip labelFormatter={(w) => `Week ${w}`} />
                <Legend iconType="circle" />
                <Line dataKey="attendance" name="Attendance" stroke="#0E6B7C" strokeWidth={2.5} dot={false} />
                <Line dataKey="marks" name="Internal marks" stroke="#7A5CC9" strokeWidth={2.5} dot={false} />
                <Line dataKey="assignments" name="Assignments" stroke="#E58A3C" strokeWidth={2.5} dot={false} />
                <Line dataKey="quiz" name="Quizzes" stroke="#8A97A8" strokeWidth={2} dot={false} strokeDasharray="4 3" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Compared with the class average">
          <div className="chart h260">
            <ResponsiveContainer>
              <BarChart data={compare} margin={{ left: -14, top: 10 }}>
                <CartesianGrid vertical={false} stroke="#E6EAF0" />
                <XAxis dataKey="name" interval={0} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend iconType="circle" />
                <Bar dataKey="You" fill="#0E6B7C" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Class" fill="#C5CEDA" radius={[5, 5, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {staff && (
        <Card title="Interventions" subtitle="Record what was done and how it went">
          <form className="inline-form" style={{ flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); add(action); }}>
            <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. Mentor meeting on Friday about attendance" aria-label="New intervention" style={{ flex: "1 1 240px" }} />
            <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority" style={{ width: "auto" }}>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} aria-label="Assign to staff" style={{ width: "auto" }}>
              <option value="">Unassigned</option>
              {(assignees.data || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role}{u.department ? ` · ${u.department}` : ""})
                </option>
              ))}
            </select>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-label="Due date" style={{ width: "auto" }} />
            <button className="btn primary" disabled={action.trim().length < 3}>Add intervention</button>
          </form>
          {interventions.length === 0 ? <p className="muted pad">Nothing logged yet.</p> : (
            <ul className="timeline">
              {interventions.map((i) => (
                <li key={i.id} className={i.status === "Done" ? "done" : ""}>
                  <div className="tl-main">
                    <b>{i.action}</b>
                    <small>
                      {i.teacher} · {i.created}
                      {i.priority ? ` · ${i.priority} priority` : ""}
                      {i.assigned_to_name ? ` · Assigned: ${i.assigned_to_name}` : ""}
                      {i.due_date ? ` · Due: ${i.due_date}` : ""}
                    </small>
                    <input defaultValue={i.outcome} placeholder="Outcome (what changed?)" onBlur={(e) => e.target.value !== i.outcome && mark(i, { outcome: e.target.value })} aria-label="Outcome" />
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <select
                      value={i.assigned_to_user_id ?? ""}
                      aria-label="Assigned staff"
                      onChange={(e) => mark(i, { assigned_to_user_id: e.target.value ? Number(e.target.value) : null })}
                    >
                      <option value="">Unassigned</option>
                      {(assignees.data || []).map((u) => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                    <select
                      value={i.status}
                      aria-label="Intervention status"
                      onChange={(e) => mark(i, { status: e.target.value })}
                    >
                      <option value="Planned">Planned</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Done">Done</option>
                    </select>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
