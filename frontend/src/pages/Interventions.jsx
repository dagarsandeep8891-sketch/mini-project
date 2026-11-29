import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Card, PageHead, Loading, ErrorBox, LEVEL_COLOR, useLoad, useToast, Empty, pct } from "../components/ui";

const PRIORITY_BADGE = { High: "badge-high", Moderate: "badge-moderate", Medium: "badge-moderate", Low: "badge-low" };

export default function Interventions() {
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const { data, error, loading, reload } = useLoad(
    () => Promise.all([
      api.interventions(statusFilter === "All" ? {} : { status: statusFilter }),
      api.interventionAnalytics(),
      api.interventionAssignees(),
    ]).then(([items, analytics, assignees]) => ({ items, analytics, assignees })),
    [statusFilter]
  );
  const toast = useToast();

  if (loading) return <Loading label="Loading interventions…" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const items = data?.items || [];
  const analytics = data?.analytics;
  const assignees = data?.assignees || [];
  const rows = items.filter((i) => priorityFilter === "All" || (i.priority || "Medium") === priorityFilter);

  const updateRow = async (id, body, msg) => {
    try {
      await api.updateIntervention(id, body);
      if (msg) toast(msg);
      reload();
    } catch (e) {
      toast(e.message, "err");
    }
  };

  const byStatus = analytics?.by_status || { Planned: 0, "In Progress": 0, Done: 0 };
  const prePost = analytics?.pre_post_risk;

  return (
    <>
      <PageHead
        title="Interventions"
        subtitle={`${analytics?.total || 0} total · ${byStatus.Planned || 0} planned · ${byStatus["In Progress"] || 0} in progress · ${byStatus.Done || 0} done`}
      />

      {analytics && (
        <div className="kpis">
          <div className="kpi" style={{ "--tone": "var(--ink)" }}>
            <span>Total Logged</span>
            <b>{analytics.total}</b>
            <small>{analytics.outcomes_logged} outcomes recorded</small>
          </div>
          <div className="kpi" style={{ "--tone": LEVEL_COLOR.High }}>
            <span>Planned</span>
            <b>{byStatus.Planned || 0}</b>
            <small>Awaiting action</small>
          </div>
          <div className="kpi" style={{ "--tone": LEVEL_COLOR.Moderate }}>
            <span>In Progress</span>
            <b>{byStatus["In Progress"] || 0}</b>
            <small>Active follow-up</small>
          </div>
          <div className="kpi" style={{ "--tone": LEVEL_COLOR.Low }}>
            <span>Completed (Done)</span>
            <b>{byStatus.Done || 0}</b>
            <small>{pct(analytics.completion_rate || 0)} completion rate</small>
          </div>
          {prePost && prePost.comparable_students > 0 && prePost.avg_risk_delta !== null && (
            <div className="kpi" style={{ "--tone": prePost.avg_risk_delta <= 0 ? LEVEL_COLOR.Low : LEVEL_COLOR.High }}>
              <span>Pre/Post Risk Delta</span>
              <b>{prePost.avg_risk_delta > 0 ? "+" : ""}{(prePost.avg_risk_delta * 100).toFixed(1)}%</b>
              <small title={prePost.note}>
                {prePost.comparable_students} comparable student{prePost.comparable_students === 1 ? "" : "s"} (correlational)
              </small>
            </div>
          )}
        </div>
      )}

      <Card>
        <div className="toolbar" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div className="seg">
            {["All", "Planned", "In Progress", "Done"].map((s) => (
              <button key={s} className={statusFilter === s ? "on" : ""} onClick={() => setStatusFilter(s)}>{s}</button>
            ))}
          </div>
          <div className="seg">
            {["All", "High", "Medium", "Low"].map((p) => (
              <button key={p} className={priorityFilter === p ? "on" : ""} onClick={() => setPriorityFilter(p)}>
                {p === "All" ? "All Priorities" : p}
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <Empty title="No interventions here" hint="Open a high-risk student and log an action to start tracking follow-up." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Action</th>
                  <th>Priority</th>
                  <th>Assigned To</th>
                  <th>Due Date</th>
                  <th>Outcome</th>
                  <th>Logged By</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <Link to={`/students/${i.student_id}`}><b>{i.student || i.student_id}</b></Link>
                      <small>{i.student_id}</small>
                    </td>
                    <td>{i.action}</td>
                    <td>
                      <span className={`badge ${PRIORITY_BADGE[i.priority || "Medium"] || "badge-moderate"}`}>
                        <i />{i.priority || "Medium"}
                      </span>
                    </td>
                    <td>
                      <select
                        value={i.assigned_to_user_id ?? ""}
                        aria-label={`Assignee for ${i.student_id}`}
                        onChange={(e) => {
                          const val = e.target.value ? Number(e.target.value) : null;
                          updateRow(i.id, { assigned_to_user_id: val }, val ? "Assignee updated" : "Assignment cleared");
                        }}
                      >
                        <option value="">Unassigned</option>
                        {assignees.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.role}{u.department ? ` · ${u.department}` : ""})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{i.due_date || <span className="muted">—</span>}</td>
                    <td style={{ minWidth: 180 }}>
                      <input
                        defaultValue={i.outcome || ""}
                        placeholder="Record outcome…"
                        aria-label={`Outcome for ${i.student_id}`}
                        style={{ width: "100%", fontSize: 13 }}
                        onBlur={(e) => {
                          if (e.target.value !== (i.outcome || "")) {
                            updateRow(i.id, { outcome: e.target.value }, "Outcome saved");
                          }
                        }}
                      />
                    </td>
                    <td>
                      <span>{i.teacher}</span>
                      <small style={{ display: "block" }}>{i.created}</small>
                    </td>
                    <td>
                      <select
                        value={i.status}
                        aria-label={`Status for ${i.student_id}`}
                        onChange={(e) => updateRow(i.id, { status: e.target.value }, `Status updated to ${e.target.value}`)}
                      >
                        <option value="Planned">Planned</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Done">Done</option>
                      </select>
                    </td>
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
