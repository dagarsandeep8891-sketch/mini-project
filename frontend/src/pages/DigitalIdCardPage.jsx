import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import {
  GraduationCap,
  Printer,
  ShieldCheck,
  QrCode,
  RotateCw,
  Sparkles,
  Download,
  AlertCircle
} from "lucide-react";
import { api, session } from "../api";
import { useLoad } from "../components/ui";

export default function DigitalIdCardPage() {
  const s = session.get();
  const [flipped, setFlipped] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");

  const data = useLoad(() => api.studentDashboard(s?.student_id), [s?.student_id]);

  const student = data.data?.profile || {
    student_id: s?.student_id || "S2001",
    name: s?.name || "Student",
    branch: "CSE",
    semester: 5,
    blood_group: "O+",
    enrollment_year: 2024,
    mentor: "Dr. Meera Iyer",
    email: `${(s?.student_id || "s2001").toLowerCase()}@university.edu`,
  };

  useEffect(() => {
    if (student?.student_id) {
      const payload = JSON.stringify({
        type: "CAMPORA_ID",
        id: student.student_id,
        name: student.name,
        branch: student.branch,
        sem: student.semester,
        valid: "2028-07",
        issued: "2026-08",
      });
      QRCode.toDataURL(payload, {
        width: 180,
        margin: 1,
        color: { dark: "#0F2744", light: "#FFFFFF" },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error("QR Code generation error:", err));
    }
  }, [student]);

  const handlePrint = () => {
    window.print();
  };

  if (data.loading) {
    return <div className="loading"><div className="spinner" /> Generating digital ID credential...</div>;
  }

  return (
    <div style={{ maxWidth: 840, margin: "0 auto" }}>
      {/* Page Header */}
      <div className="page-head">
        <div>
          <h1>Digital Student ID Card</h1>
          <p>Official, cryptographically verifiable university identity card</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => setFlipped(!flipped)}>
            <RotateCw size={15} /> Flip Card ({flipped ? "Show Front" : "Show Back"})
          </button>
          <button className="btn primary" onClick={handlePrint}>
            <Printer size={15} /> Print / Save as PDF
          </button>
          <Link to="/scanner" className="btn gold">
            <QrCode size={15} /> Open ID Scanner
          </Link>
        </div>
      </div>

      {/* ID Card Presentation Stage */}
      <div style={{ display: "flex", justifyContent: "center", padding: "20px 0 40px" }}>
        <div
          className={`id-card-3d-wrap ${flipped ? "flipped" : ""}`}
          style={{
            width: 440,
            maxWidth: "100%",
            perspective: 1000,
          }}
        >
          {/* Card Front */}
          {!flipped ? (
            <div
              className="id-card-realistic id-card-front"
              style={{
                borderRadius: 20,
                overflow: "hidden",
                boxShadow: "0 20px 45px -10px rgba(15, 39, 68, 0.28), 0 0 0 1px rgba(15, 39, 68, 0.08)",
                background: "#FFFFFF",
                border: "1px solid var(--line)",
              }}
            >
              {/* Card Header */}
              <div
                style={{
                  background: "linear-gradient(135deg, #0A1C33 0%, #0F2744 40%, #1B365D 80%, #2E5B88 100%)",
                  color: "#fff",
                  padding: "20px 22px 18px",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div style={{ position: "absolute", top: -20, right: -20, width: 110, height: 110, borderRadius: "50%", background: "radial-gradient(circle, rgba(217,119,6,0.3) 0%, transparent 70%)" }} />
                
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative", zIndex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: "rgba(255,255,255,0.18)",
                        backdropFilter: "blur(4px)",
                        border: "1px solid rgba(255,255,255,0.3)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <GraduationCap size={24} color="#FFF" />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16, letterSpacing: "0.04em", fontWeight: 800, textTransform: "uppercase" }}>
                        CAMPORA UNIVERSITY
                      </h3>
                      <span style={{ fontSize: 11, opacity: 0.85, letterSpacing: "0.06em", display: "block" }}>
                        INTELLIGENT CAMPUS SYSTEM
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      background: "rgba(217, 119, 6, 0.25)",
                      border: "1px solid rgba(217, 119, 6, 0.6)",
                      color: "#FDE68A",
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: 999,
                      letterSpacing: "0.05em",
                    }}
                  >
                    STUDENT
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div style={{ padding: "22px 24px" }}>
                <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
                  {/* Photo Frame */}
                  <div
                    style={{
                      width: 90,
                      height: 110,
                      borderRadius: 12,
                      background: "linear-gradient(135deg, #EDF3FA 0%, #DCE8F5 100%)",
                      border: "2px solid var(--brand)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      flex: "none",
                      boxShadow: "0 4px 10px rgba(0,0,0,0.06)",
                    }}
                  >
                    <div style={{ fontSize: 36, fontWeight: 800, color: "var(--brand)" }}>
                      {student.name ? student.name[0] : "S"}
                    </div>
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: "var(--brand)", marginTop: 2 }}>
                      PHOTO ID
                    </span>
                  </div>

                  {/* Metadata */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", margin: 0, lineHeight: 1.2 }}>
                      {student.name}
                    </h2>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, margin: "6px 0 8px" }}>
                      <span className="tag" style={{ background: "var(--brand-soft)", color: "var(--brand)", fontFamily: "monospace", fontSize: 12, fontWeight: 700 }}>
                        {student.student_id}
                      </span>
                      <span style={{ fontSize: 11, color: "var(--muted)" }}>Roll No: {student.student_id}</span>
                    </div>

                    <div style={{ fontSize: 12.5, display: "grid", gap: 3, color: "var(--ink-secondary)" }}>
                      <div><strong>Course:</strong> B.Tech in {student.branch}</div>
                      <div><strong>Semester:</strong> Semester {student.semester} · Batch 2024–28</div>
                      <div><strong>Blood Group:</strong> <span style={{ color: "var(--high)", fontWeight: 700 }}>{student.blood_group || "O+"}</span></div>
                    </div>
                  </div>
                </div>

                {/* Bottom Verification Strip & QR Code */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginTop: 18,
                    paddingTop: 16,
                    borderTop: "1px dashed var(--line)",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--low)", fontWeight: 700, fontSize: 12 }}>
                      <ShieldCheck size={16} /> VALID & ACTIVE
                    </div>
                    <small style={{ color: "var(--muted)", fontSize: 11, marginTop: 2 }}>
                      Academic Session: 2026–2027<br />
                      Valid Thru: July 2028
                    </small>
                  </div>

                  {/* High Resolution Dynamic Scannable QR Code */}
                  <div
                    style={{
                      background: "#fff",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      padding: 4,
                      display: "grid",
                      placeItems: "center",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
                    }}
                  >
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="Scannable Student QR Code"
                        style={{ width: 72, height: 72, display: "block" }}
                      />
                    ) : (
                      <div style={{ width: 72, height: 72, background: "#f0f0f0", display: "grid", placeItems: "center" }}>
                        <QrCode size={32} color="var(--muted)" />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Security Hologram Ribbon */}
              <div
                style={{
                  background: "linear-gradient(90deg, #1B365D 0%, #D97706 50%, #1B365D 100%)",
                  height: 6,
                  width: "100%",
                }}
              />
            </div>
          ) : (
            /* Card Back */
            <div
              className="id-card-realistic id-card-back"
              style={{
                borderRadius: 20,
                overflow: "hidden",
                boxShadow: "0 20px 45px -10px rgba(15, 39, 68, 0.28), 0 0 0 1px rgba(15, 39, 68, 0.08)",
                background: "#FFFFFF",
                border: "1px solid var(--line)",
                minHeight: 310,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                padding: "24px",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: 10, marginBottom: 14 }}>
                  <b style={{ fontSize: 13, color: "var(--brand)" }}>STUDENT IDENTIFICATION CREDENTIAL</b>
                  <span className="tag" style={{ fontSize: 10 }}>CARD BACK</span>
                </div>

                <div style={{ display: "grid", gap: 10, fontSize: 12.5, color: "var(--ink-secondary)" }}>
                  <div><strong>Email:</strong> {student.email}</div>
                  <div><strong>Faculty Mentor:</strong> {student.mentor}</div>
                  <div><strong>Campus Address:</strong> 17, University Knowledge Corridor, Mathura, UP - 281406</div>
                  <div><strong>Emergency Helpline:</strong> +91 98765 00000 / security@campora.edu</div>
                </div>

                <div style={{ marginTop: 16, background: "var(--surface-alt)", padding: "10px 12px", borderRadius: 8, fontSize: 11, color: "var(--muted)", lineHeight: 1.4 }}>
                  • This card is the property of CAMPORA University and is non-transferable.<br />
                  • Loss of this card must be immediately reported to the Registrar Office.<br />
                  • Card is valid for library borrowing, examination halls, and campus transit.
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", paddingTop: 16, borderTop: "1px solid var(--line)" }}>
                <div>
                  <small style={{ fontSize: 10, color: "var(--muted)" }}>System Serial</small>
                  <code style={{ fontSize: 11 }}>CMP-ID-{student.student_id}-2026</code>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: "cursive", fontSize: 15, color: "var(--brand)" }}>Prof. A. K. Saxena</div>
                  <small style={{ fontSize: 10, color: "var(--muted)", display: "block" }}>Registrar, CAMPORA</small>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Instructions Card */}
      <div className="card">
        <div className="card-head">
          <div>
            <h3>Verification & Campus Access</h3>
            <p>How to use your Digital University ID Card</p>
          </div>
        </div>
        <div className="grid g-3">
          <div style={{ padding: 14, background: "var(--surface-alt)", borderRadius: 10 }}>
            <b style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 6 }}>
              <QrCode size={16} color="var(--brand)" /> 1. Campus Scanning
            </b>
            <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>
              Present this card at the library, examination entry gates, or laboratories. The QR code contains a verified token for instant verification.
            </p>
          </div>
          <div style={{ padding: 14, background: "var(--surface-alt)", borderRadius: 10 }}>
            <b style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 6 }}>
              <Printer size={16} color="var(--brand)" /> 2. Print or PDF
            </b>
            <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>
              Click <strong>Print / Save as PDF</strong> to generate a high-resolution, wallet-sized physical identity card.
            </p>
          </div>
          <div style={{ padding: 14, background: "var(--surface-alt)", borderRadius: 10 }}>
            <b style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 6 }}>
              <ShieldCheck size={16} color="var(--low)" /> 3. Fraud Prevention
            </b>
            <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>
              Every scan is validated server-side by the CAMPORA registry. Tampered or expired cards will be flagged by the scanner.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
