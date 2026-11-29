import { useState, useEffect, useRef } from "react";
import { Sparkles, Send, X, Bot, User, CheckCircle2, HelpCircle } from "lucide-react";
import { api } from "../api";

export default function AiAssistant({ open, onClose, user }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const endRef = useRef(null);

  useEffect(() => {
    if (open && messages.length === 0) {
      const initialGreeting = user?.role === "student"
        ? `Hello **${user.name}**! I am your **CAMPORA Campus Assistant**. I have live access to your attendance records, timetable, assignments, exam schedule, and fee status. How can I assist you today?`
        : user?.role === "teacher"
        ? `Hello **${user.name}**! I am your **CAMPORA Faculty Intelligence Assistant**. Ask me about your assigned courses, enrolled students, or students flagged by the At-Risk prediction radar.`
        : `Hello Administrator **${user.name}**! I can summarize campus enrollment, fee collections, and department at-risk metrics.`;

      const initialSuggestions = user?.role === "student"
        ? ["What is my attendance status?", "What classes do I have today?", "What assignments are due?", "Do I have any fee dues?"]
        : user?.role === "teacher"
        ? ["Show At-Risk students in my classes", "What are the pending leaves?", "How do I mark attendance?"]
        : ["Show campus health summary", "What is the fee collection rate?", "Department risk breakdown"];

      setMessages([{ sender: "bot", text: initialGreeting, context: ["CAMPORA Knowledge Base"] }]);
      setSuggestions(initialSuggestions);
    }
  }, [open, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendQuery = async (queryText) => {
    const q = (queryText || input).trim();
    if (!q || loading) return;

    const userMsg = { sender: "user", text: q };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await api.aiChat(q);
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: res.reply,
          context: res.context_used,
        },
      ]);
      if (res.suggestions && res.suggestions.length) {
        setSuggestions(res.suggestions);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: `⚠️ **Error retrieving information:** ${err.message || "Failed to reach assistant service."}`,
          context: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQuery();
    }
  };

  if (!open) return null;

  return (
    <div className="ai-drawer-overlay" onClick={onClose}>
      <div className="ai-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="ai-drawer-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "grid", placeItems: "center" }}>
              <Sparkles size={18} />
            </div>
            <div>
              <b style={{ fontSize: 15, display: "block" }}>CAMPORA AI Assistant</b>
              <small style={{ color: "rgba(255,255,255,0.75)", fontSize: 11 }}>Intelligent Campus Copilot</small>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} style={{ color: "#fff" }} aria-label="Close assistant">
            <X size={19} />
          </button>
        </div>

        <div className="ai-drawer-messages">
          {messages.map((m, idx) => (
            <div key={idx} className={`chat-msg ${m.sender}`}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, opacity: 0.8, fontSize: 11.5 }}>
                {m.sender === "bot" ? <Bot size={13} /> : <User size={13} />}
                <span>{m.sender === "bot" ? "Assistant" : user?.name || "You"}</span>
              </div>
              <div style={{ whiteSpace: "pre-wrap" }}>
                {m.text.split("\n").map((line, lIdx) => {
                  // Render markdown-like bold text easily
                  const formatted = line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/`(.*?)`/g, "<code>$1</code>");
                  return <p key={lIdx} dangerouslySetInnerHTML={{ __html: formatted }} style={{ marginBottom: line ? 4 : 8 }} />;
                })}
              </div>
              {m.context && m.context.length > 0 && (
                <div style={{ marginTop: 8, display: "flex", gap: 5, flexWrap: "wrap" }}>
                  {m.context.map((c, cIdx) => (
                    <span key={cIdx} className="tag" style={{ fontSize: 10.5, background: "rgba(0,0,0,0.06)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <CheckCircle2 size={10} color="#16A34A" /> {c}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="chat-msg bot" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
              <span className="muted" style={{ fontSize: 13 }}>Analyzing university records...</span>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {suggestions.length > 0 && (
          <div style={{ padding: "8px 18px", borderTop: "1px solid var(--line-light)", background: "var(--surface-alt)", display: "flex", gap: 6, overflowX: "auto" }}>
            {suggestions.map((s, i) => (
              <button key={i} className="chip" onClick={() => sendQuery(s)} style={{ fontSize: 12, padding: "4px 10px", flex: "none" }}>
                <HelpCircle size={12} color="var(--brand)" /> {s}
              </button>
            ))}
          </div>
        )}

        <div className="ai-drawer-footer">
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type="text"
              placeholder="Ask about attendance, timetable, dues..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              style={{ margin: 0, padding: "9px 12px", borderRadius: "var(--radius-sm)" }}
            />
            <button className="btn primary sm" onClick={() => sendQuery()} disabled={!input.trim() || loading} style={{ padding: "0 14px" }}>
              <Send size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
