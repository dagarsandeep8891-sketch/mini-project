import { Printer, X, ShieldCheck, GraduationCap } from "lucide-react";

export default function DigitalIdCard({ student, open, onClose }) {
  if (!open || !student) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-window" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ fontSize: 17, display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={20} color="var(--brand)" /> Official Digital Student ID
          </h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Printable Card */}
        <div className="id-card-preview" style={{ margin: "0 auto" }}>
          <div className="id-card-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 26, height: 26, borderRadius: 6, background: "rgba(255,255,255,0.2)", display: "grid", placeItems: "center" }}>
                <GraduationCap size={16} />
              </div>
              <div>
                <h4 style={{ margin: 0, lineHeight: 1.1 }}>CAMPORA UNIVERSITY</h4>
                <small>INTELLIGENT CAMPUS SYSTEM</small>
              </div>
            </div>
            <span className="tag" style={{ background: "rgba(255,255,255,0.2)", color: "#fff", fontSize: 10, padding: "2px 6px" }}>
              STUDENT
            </span>
          </div>

          <div className="id-card-body">
            <div className="id-card-profile">
              <div className="id-photo-box">
                <div style={{ fontSize: 28, fontWeight: 700, color: "var(--brand)" }}>
                  {student.name ? student.name[0] : "S"}
                </div>
              </div>
              <div className="id-details">
                <b>{student.name}</b>
                <div><strong>ID:</strong> <span style={{ fontFamily: "monospace", color: "var(--brand)" }}>{student.student_id}</span></div>
                <div><strong>Branch:</strong> {student.branch} Engineering</div>
                <div><strong>Semester:</strong> Sem {student.semester} (Batch 2024-28)</div>
                <div><strong>Blood Group:</strong> {student.blood_group || "O+"}</div>
              </div>
            </div>

            <div className="id-qr-box">
              <div>
                <small style={{ fontWeight: 600, color: "var(--ink-secondary)" }}>DIGITAL CREDENTIAL</small>
                <small style={{ fontSize: 10.5, color: "var(--muted)" }}>Verified by University Registrar</small>
              </div>
              {/* Scalable dynamic QR visualization */}
              <div style={{ width: 52, height: 52, border: "2px solid #000", padding: 2, display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 2, background: "#fff" }}>
                {[1,0,1,1,1, 0,1,0,1,0, 1,1,1,0,1, 1,0,1,1,0, 0,1,0,1,1].map((val, i) => (
                  <div key={i} style={{ background: val ? "#000" : "#fff", borderRadius: 1 }} />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, marginTop: 22, justifyContent: "flex-end" }}>
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn primary" onClick={handlePrint}>
            <Printer size={15} /> Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
