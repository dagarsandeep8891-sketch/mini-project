import { useRef, useState } from "react";
import { UploadCloud, Download, CheckCircle2, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { Card, PageHead, useToast } from "../components/ui";

export default function Upload() {
  const input = useRef();
  const nav = useNavigate();
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");

  const pick = (f) => { if (f) { setFile(f); setRes(null); setErr(""); } };
  const send = async () => {
    setBusy(true); setErr("");
    try { setRes(await api.upload(file)); toast("Upload complete"); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const template = async () => {
    const txt = await api.template();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv" }));
    a.download = "student_data_template.csv"; a.click();
  };

  return (
    <>
      <PageHead title="Upload data" subtitle="Add weekly marks, attendance and behaviour. Predictions run automatically.">
        <button className="btn" onClick={template}><Download size={16} />Download template</button>
      </PageHead>

      <div className="grid g-3-2">
        <Card title="1. Choose your file" subtitle="CSV or Excel, up to 5 MB. One row per student per week.">
          <div className={`drop ${drag ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }} onClick={() => input.current.click()}
            role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current.click()}>
            <UploadCloud size={34} />
            <b>{file ? file.name : "Drop a file here or click to browse"}</b>
            <span>{file ? `${(file.size / 1024).toFixed(1)} KB` : ".csv, .xlsx"}</span>
            <input ref={input} type="file" accept=".csv,.xlsx,.xls" hidden onChange={(e) => pick(e.target.files[0])} />
          </div>
          {err && <div className="form-error" role="alert">{err}</div>}
          <button className="btn primary wide" disabled={!file || busy} onClick={send}>{busy ? "Checking and scoring…" : "Upload and run prediction"}</button>
        </Card>

        <Card title="Required columns">
          <ul className="cols">
            {["student_id", "name", "branch", "semester", "week", "attendance_pct", "internal_marks", "assignment_completion", "quiz_avg", "lms_logins", "late_submissions", "prev_gpa", "backlogs", "study_hours"].map((c) => <li key={c}>{c}</li>)}
          </ul>
          <p className="muted small">Predictions start from week 4. Percentages are 0–100, GPA is 0–10.</p>
        </Card>
      </div>

      {res && (
        <Card title="Result">
          <div className="result">
            <div className="res-box ok"><CheckCircle2 size={20} /><div><b>{res.rows_ok}</b><span>rows saved</span></div></div>
            <div className={`res-box ${res.rows_failed ? "bad" : "ok"}`}><AlertTriangle size={20} /><div><b>{res.rows_failed}</b><span>rows need fixing</span></div></div>
            {res.predictions && <div className="res-box"><div><b>{res.predictions.high}</b><span>of these students are High risk</span></div></div>}
          </div>
          {res.errors.length > 0 && (
            <div className="table-wrap">
              <table className="table"><thead><tr><th>Row in file</th><th>Problem</th></tr></thead>
                <tbody>{res.errors.map((e, i) => <tr key={i}><td>{e.row}</td><td>{e.problem}</td></tr>)}</tbody></table>
            </div>
          )}
          {res.rows_ok > 0 && <button className="btn" onClick={() => nav("/students")}>View students</button>}
        </Card>
      )}
    </>
  );
}
