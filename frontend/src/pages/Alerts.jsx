import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, ExternalLink, PlusCircle } from "lucide-react";
import { api } from "../api";
import { Card, PageHead, Loading, ErrorBox, useLoad, useToast, Empty } from "../components/ui";

export default function Alerts() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { data, error, loading, reload } = useLoad(() => api.alerts(unreadOnly), [unreadOnly]);
  const toast = useToast();
  const nav = useNavigate();

  const [modalAlert, setModalAlert] = useState(null);
  const [actionText, setActionText] = useState("");
  const [priority, setPriority] = useState("High");
  const [dueDate, setDueDate] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [saving, setSaving] = useState(false);
  const assignees = useLoad(() => api.interventionAssignees(), []);

  const markOne = async (id) => {
    try {
      await api.readAlert(id);
      toast("Alert marked as read");
      reload();
    } catch (e) {
      toast(e.message, "err");
    }
  };

  const acknowledgeOne = async (id) => {
    try {
      await api.acknowledgeAlert(id);
      toast("Alert acknowledged");
      reload();
    } catch (e) {
      toast(e.message, "err");
    }
  };

  const markAll = async () => {
    try {
      await api.readAlerts();
      toast("All visible alerts marked as read");
      reload();
    } catch (e) {
      toast(e.message, "err");
    }
  };

  const submitIntervention = async (e) => {
    e.preventDefault();
    if (!modalAlert || actionText.trim().length < 3) return;
    setSaving(true);
    try {
      await api.addIntervention(modalAlert.student_id, actionText.trim(), {
        priority,
        due_date: dueDate || null,
        assigned_to_user_id: assigneeId ? Number(assigneeId) : null,
      });
      toast(`Intervention logged for ${modalAlert.student_id}`);
      setModalAlert(null);
      setActionText("");
      setDueDate("");
      setAssigneeId("");
    } catch (err) {
      toast(err.message, "err");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading label="Loading early risk alerts…" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const list = data || [];
  const unreadCount = list.filter((a) => !a.is_read).length;

  return (
    <>
      <PageHead
        title="Early Risk Alerts"
        subtitle={`${list.length} alert${list.length === 1 ? "" : "s"} shown · ${unreadCount} unread`}
      >
        {unreadCount > 0 && (
          <button className="btn primary" onClick={markAll}>
            <Check size={16} /> Mark all read
          </button>
        )}
      </PageHead>

      <Card>
        <div className="toolbar">
          <div className="seg">
            <button className={!unreadOnly ? "on" : ""} onClick={() => setUnreadOnly(false)}>All Alerts</button>
            <button className={unreadOnly ? "on" : ""} onClick={() => setUnreadOnly(true)}>Unread Only</button>
          </div>
        </div>

        {list.length === 0 ? (
          <Empty
            title={unreadOnly ? "No unread alerts" : "No alerts yet"}
            hint="Early alerts are generated automatically when a student transitions to High risk."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Student</th>
                  <th>Week</th>
                  <th>Alert Message</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} className={!a.is_read ? "row-high" : ""}>
                    <td>
                      <span className={`badge ${a.is_read ? "badge-low" : "badge-high"}`}>
                        <i />{a.is_read ? "Read" : "Unread"}
                      </span>
                      {a.acknowledged_at ? (
                        <small style={{ display: "block", marginTop: 3 }}>
                          Ack: {a.acknowledged_by_name || "Staff"}
                        </small>
                      ) : a.escalation_status === "escalated" ? (
                        <small style={{ display: "block", marginTop: 3, color: "var(--high)" }}>
                          Escalated to HOD
                        </small>
                      ) : (
                        <small style={{ display: "block", marginTop: 3 }} className="muted">
                          Pending ack
                        </small>
                      )}
                      {a.delivery_summary && a.delivery_summary.total > 0 && (
                        <small style={{ display: "block", marginTop: 2 }} className="muted">
                          Delivery: {a.delivery_summary.status} ({a.delivery_summary.sent}/{a.delivery_summary.total})
                        </small>
                      )}
                    </td>
                    <td><code>{a.student_id}</code></td>
                    <td>W{a.week}</td>
                    <td>{a.message}</td>
                    <td>{a.created}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {!a.is_read && (
                          <button className="btn sm" onClick={() => markOne(a.id)}>
                            <Check size={13} /> Read
                          </button>
                        )}
                        {!a.acknowledged_at && (
                          <button className="btn sm" onClick={() => acknowledgeOne(a.id)}>
                            <Check size={13} /> Acknowledge
                          </button>
                        )}
                        <button className="btn sm" onClick={() => nav(`/students/${a.student_id}`)}>
                          <ExternalLink size={13} /> Profile
                        </button>
                        <button
                          className="btn sm primary"
                          onClick={() => {
                            setModalAlert(a);
                            setActionText(`Follow-up for Week ${a.week} High-risk alert`);
                          }}
                        >
                          <PlusCircle size={13} /> Intervene
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modalAlert && (
        <div className="modal-overlay" onClick={() => setModalAlert(null)}>
          <div className="modal-window" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 0 }}>
              <Bell size={18} /> Log Intervention for {modalAlert.student_id}
            </h3>
            <p className="muted" style={{ fontSize: 13 }}>{modalAlert.message}</p>
            <form className="stack" onSubmit={submitIntervention}>
              <div>
                <label>Action Plan</label>
                <input
                  value={actionText}
                  onChange={(e) => setActionText(e.target.value)}
                  placeholder="Describe intervention action…"
                  required
                  minLength={3}
                />
              </div>
              <div className="grid g-2">
                <div>
                  <label>Priority</label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label>Due Date (Optional)</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
              </div>
              <div>
                <label>Assign To (Optional)</label>
                <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {(assignees.data || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role}{u.department ? ` · ${u.department}` : ""})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
                <button type="button" className="btn" onClick={() => setModalAlert(null)}>Cancel</button>
                <button type="submit" className="btn primary" disabled={saving || actionText.trim().length < 3}>
                  {saving ? "Saving…" : "Save Intervention"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
