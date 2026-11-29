import { useState, useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  Camera,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCw,
  Search,
  ShieldCheck,
  UserCheck,
  GraduationCap,
  Sparkles,
  StopCircle
} from "lucide-react";
import { api } from "../api";
import { useToast } from "../components/ui";

export default function IdScanner() {
  const toast = useToast();
  const [mode, setMode] = useState("camera"); // camera | manual
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [manualId, setManualId] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [cameraError, setCameraError] = useState("");

  const scannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);

  // Initialize or cleanup scanner
  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const startScanner = async () => {
    setCameraError("");
    setScanResult(null);

    try {
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode("qr-reader-container");
      }

      await html5QrCodeRef.current.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
        },
        async (decodedText) => {
          // Successful QR scan! Stop camera and verify
          try {
            await html5QrCodeRef.current.stop();
            setScanning(false);
          } catch {}

          handleVerifyQr(decodedText);
        },
        (errorMessage) => {
          // ignore scan frame errors
        }
      );

      setScanning(true);
    } catch (err) {
      console.warn("Camera start error:", err);
      setCameraError(
        "Could not access video camera. Please ensure camera permissions are granted in your browser, or use the Manual ID Verification option below."
      );
      setScanning(false);
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
      try {
        await html5QrCodeRef.current.stop();
      } catch {}
    }
    setScanning(false);
  };

  const handleVerifyQr = async (qrText) => {
    setLoading(true);
    setScanResult(null);

    try {
      const res = await api.verifyId({ qr_data: qrText });
      setScanResult(res);
      if (res.valid) {
        toast.show(`Verified: ${res.student.name} (${res.student.student_id})`, "ok");
      } else {
        toast.show("Verification failed: ID not found in registry.", "err");
      }
    } catch (err) {
      toast.show(err.message || "Error validating credential.", "err");
      setScanResult({ valid: false, message: err.message || "Verification request failed." });
    } finally {
      setLoading(false);
    }
  };

  const handleManualVerify = async (e) => {
    e.preventDefault();
    const query = manualId.trim();
    if (!query) return;

    setLoading(true);
    setScanResult(null);

    try {
      const res = await api.verifyId({ student_id: query });
      setScanResult(res);
      if (res.valid) {
        toast.show(`Verified: ${res.student.name} (${res.student.student_id})`, "ok");
      } else {
        toast.show("ID not found in active database.", "err");
      }
    } catch (err) {
      toast.show(err.message, "err");
      setScanResult({ valid: false, message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const resetVerification = () => {
    setScanResult(null);
    setManualId("");
    if (mode === "camera") {
      startScanner();
    }
  };

  return (
    <div style={{ maxWidth: 840, margin: "0 auto" }}>
      {/* Header */}
      <div className="page-head">
        <div>
          <h1>ID Card Scanner & Verification</h1>
          <p>Real-time credential validation against the CAMPORA registry</p>
        </div>
        <div className="page-actions">
          <div className="seg">
            <button
              className={mode === "camera" ? "on" : ""}
              onClick={() => { setMode("camera"); stopScanner(); setScanResult(null); }}
            >
              <Camera size={14} style={{ marginRight: 6 }} /> Camera Scanner
            </button>
            <button
              className={mode === "manual" ? "on" : ""}
              onClick={() => { setMode("manual"); stopScanner(); setScanResult(null); }}
            >
              <Search size={14} style={{ marginRight: 6 }} /> Manual Entry
            </button>
          </div>
        </div>
      </div>

      {/* Main Scanner Section */}
      <div className="grid g-3-2">
        <div>
          {/* CAMERA SCANNER VIEW */}
          {mode === "camera" && (
            <div className="card">
              <div className="card-head">
                <div>
                  <h3>Camera QR Scanner</h3>
                  <p>Align the student ID card's QR code within the viewfinder box</p>
                </div>
                <div>
                  {!scanning ? (
                    <button className="btn primary sm" onClick={startScanner}>
                      <Camera size={15} /> Start Camera
                    </button>
                  ) : (
                    <button className="btn sm" onClick={stopScanner} style={{ color: "var(--high)", borderColor: "var(--high)" }}>
                      <StopCircle size={15} /> Stop Camera
                    </button>
                  )}
                </div>
              </div>

              {cameraError && (
                <div className="form-error" style={{ marginBottom: 16 }}>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <AlertTriangle size={18} style={{ flex: "none", marginTop: 2 }} />
                    <div>
                      <strong>Camera Unavailable:</strong> {cameraError}
                    </div>
                  </div>
                </div>
              )}

              {/* Viewfinder & QR Reader Container */}
              <div
                style={{
                  position: "relative",
                  background: "#0A1C33",
                  borderRadius: 14,
                  overflow: "hidden",
                  minHeight: 280,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  id="qr-reader-container"
                  style={{ width: "100%", maxWidth: 380 }}
                />

                {!scanning && !cameraError && (
                  <div style={{ textAlign: "center", padding: 36, color: "#fff" }}>
                    <div style={{ width: 56, height: 56, borderRadius: "50%", background: "rgba(255,255,255,0.12)", display: "grid", placeItems: "center", margin: "0 auto 14px" }}>
                      <Camera size={28} />
                    </div>
                    <b style={{ fontSize: 16, display: "block" }}>Camera is Ready</b>
                    <p style={{ opacity: 0.8, fontSize: 13, marginTop: 4, maxWidth: 280 }}>
                      Click <strong>Start Camera</strong> to scan a student's digital or printed identity card.
                    </p>
                    <button className="btn primary" onClick={startScanner} style={{ marginTop: 16 }}>
                      Launch Scanner
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MANUAL ID ENTRY VIEW */}
          {mode === "manual" && (
            <div className="card">
              <div className="card-head">
                <div>
                  <h3>Manual ID Verification</h3>
                  <p>Look up student records directly by their University Student ID</p>
                </div>
              </div>

              <form onSubmit={handleManualVerify} className="stack">
                <div>
                  <label>University Student ID / Roll Number</label>
                  <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                    <input
                      type="text"
                      placeholder="e.g. S2001, S2002, S2003..."
                      value={manualId}
                      onChange={(e) => setManualId(e.target.value)}
                      style={{ margin: 0 }}
                      required
                    />
                    <button type="submit" className="btn primary" disabled={loading}>
                      <Search size={15} /> Verify
                    </button>
                  </div>
                </div>

                <div className="demo" style={{ marginTop: 12 }}>
                  <span>Quick Test IDs:</span>
                  <div>
                    {["S2001", "S2002", "S2003", "S2004", "S2005"].map((testId) => (
                      <button
                        type="button"
                        key={testId}
                        className="chip"
                        onClick={() => { setManualId(testId); }}
                      >
                        {testId}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* VERIFICATION RESULT PANEL */}
        <div>
          <div className="card">
            <div className="card-head">
              <div>
                <h3>Verification Result</h3>
                <p>Official registry status</p>
              </div>
            </div>

            {loading && (
              <div className="loading">
                <div className="spinner" /> Validating credentials with registry...
              </div>
            )}

            {!loading && !scanResult && (
              <div className="empty">
                <ShieldCheck size={36} color="var(--muted)" style={{ margin: "0 auto 10px" }} />
                <strong>Awaiting Scan or Input</strong>
                <p>Scan a QR code or enter an ID to view verified student details.</p>
              </div>
            )}

            {!loading && scanResult && (
              <div>
                {scanResult.valid ? (
                  <div>
                    {/* Verified Status Banner */}
                    <div
                      style={{
                        background: "var(--low-soft)",
                        border: "1px solid rgba(22, 163, 74, 0.3)",
                        padding: "14px 16px",
                        borderRadius: 12,
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        marginBottom: 16,
                      }}
                    >
                      <CheckCircle2 size={24} color="var(--low)" />
                      <div>
                        <b style={{ color: "var(--low)", fontSize: 15, display: "block" }}>
                          AUTHENTIC & VERIFIED
                        </b>
                        <span style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                          Credential issued by Office of the Registrar
                        </span>
                      </div>
                    </div>

                    {/* Student Profile Card */}
                    <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 16 }}>
                      <div
                        style={{
                          width: 58,
                          height: 58,
                          borderRadius: 12,
                          background: "var(--brand-soft)",
                          color: "var(--brand)",
                          display: "grid",
                          placeItems: "center",
                          fontSize: 22,
                          fontWeight: 700,
                          flex: "none",
                        }}
                      >
                        {scanResult.student.name[0]}
                      </div>
                      <div>
                        <h3 style={{ fontSize: 17, margin: 0 }}>{scanResult.student.name}</h3>
                        <code style={{ fontSize: 13, color: "var(--brand)" }}>{scanResult.student.student_id}</code>
                        <span className="tag" style={{ marginLeft: 6, fontSize: 11 }}>
                          Sem {scanResult.student.semester}
                        </span>
                      </div>
                    </div>

                    {/* Detailed Metadata Grid */}
                    <div style={{ display: "grid", gap: 8, fontSize: 13, background: "var(--surface-alt)", padding: "14px", borderRadius: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="muted">Department:</span>
                        <b>{scanResult.student.department}</b>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="muted">Program:</span>
                        <b>{scanResult.student.course}</b>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="muted">Enrolled Year:</span>
                        <b>{scanResult.student.enrollment_year}</b>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="muted">Card Validity:</span>
                        <b style={{ color: "var(--low)" }}>{scanResult.student.valid_until}</b>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="muted">Attendance Rate:</span>
                        <b>{scanResult.student.attendance_pct}%</b>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="muted">Fee Status:</span>
                        <span className={`badge badge-${scanResult.student.fee_status === "Paid" ? "low" : "high"}`}>
                          {scanResult.student.fee_status}
                        </span>
                      </div>
                    </div>

                    <button className="btn primary wide" onClick={resetVerification} style={{ marginTop: 16 }}>
                      <RotateCw size={14} /> Scan Next Student ID
                    </button>
                  </div>
                ) : (
                  <div>
                    {/* Invalid / Not Found Banner */}
                    <div
                      style={{
                        background: "var(--high-soft)",
                        border: "1px solid rgba(220, 38, 38, 0.3)",
                        padding: "16px",
                        borderRadius: 12,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 12,
                        marginBottom: 16,
                      }}
                    >
                      <XCircle size={24} color="var(--high)" style={{ flex: "none", marginTop: 2 }} />
                      <div>
                        <b style={{ color: "var(--high)", fontSize: 15, display: "block" }}>
                          UNVERIFIED / INVALID ID
                        </b>
                        <p style={{ fontSize: 13, color: "var(--ink)", margin: "4px 0 0" }}>
                          {scanResult.message}
                        </p>
                      </div>
                    </div>

                    <p className="muted small" style={{ marginBottom: 16 }}>
                      The scanned credential does not correspond to an active enrolled student in the UniConnect database. Ensure the card was issued by UniConnect University.
                    </p>

                    <button className="btn wide" onClick={resetVerification}>
                      <RotateCw size={14} /> Try Another Scan
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
