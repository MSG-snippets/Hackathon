import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type LearnerType = "new_joiner" | "existing_member";

type Recording = {
  id: string;
  title: string;
  topic: string;
  audience: string[];
  duration_minutes: number;
  priority: number;
  sharepoint_url: string;
  owner: string;
};

type ToolEvent = {
  name: string;
  item: unknown;
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";

type IconName = "book" | "check" | "clipboard" | "download" | "loader" | "mail" | "play" | "radio" | "search" | "send" | "user";

function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, React.ReactNode> = {
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16" /><path d="M8 7h8" /></>,
    check: <><path d="M20 6 9 17l-5-5" /><path d="M21 12a9 9 0 1 1-3-6.7" /></>,
    clipboard: <><path d="M9 3h6l1 2h3v16H5V5h3z" /><path d="M9 11h6" /><path d="M9 15h4" /></>,
    download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>,
    loader: <><path d="M21 12a9 9 0 0 1-9 9" /><path d="M3 12a9 9 0 0 1 9-9" /></>,
    mail: <><path d="M4 6h16v12H4z" /><path d="m4 7 8 6 8-6" /></>,
    play: <><circle cx="12" cy="12" r="9" /><path d="m10 8 6 4-6 4z" /></>,
    radio: <><circle cx="12" cy="12" r="2" /><path d="M16 8a5.5 5.5 0 0 1 0 8" /><path d="M8 8a5.5 5.5 0 0 0 0 8" /><path d="M19 5a10 10 0 0 1 0 14" /><path d="M5 5a10 10 0 0 0 0 14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    send: <><path d="M22 2 11 13" /><path d="m22 2-7 20-4-9-9-4z" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>
  };
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...common}>{paths[name]}</svg>;
}

function App() {
  const [name, setName] = useState("");
  const [sapid, setSapid] = useState("");
  const [learnerType, setLearnerType] = useState<LearnerType>("new_joiner");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("Create my training plan and tell me the first recording to complete.");
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [completed, setCompleted] = useState<string[]>([]);
  const [answer, setAnswer] = useState("");
  const [events, setEvents] = useState<ToolEvent[]>([]);
  const [status, setStatus] = useState("Idle");
  const [busy, setBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}/api/recordings`)
      .then((response) => response.json())
      .then(setRecordings)
      .catch(() => setStatus("Recording catalog unavailable"));
  }, []);

  useEffect(() => {
    if (!sapid.trim()) {
      setCompleted([]);
      return;
    }
    const raw = window.localStorage.getItem(`training-desk-completed-${sapid.trim()}`);
    setCompleted(raw ? JSON.parse(raw) : []);
  }, [sapid]);

  useEffect(() => {
    if (!sapid.trim()) return;
    window.localStorage.setItem(`training-desk-completed-${sapid.trim()}`, JSON.stringify(completed));
  }, [completed, sapid]);

  const filteredRecordings = useMemo(() => {
    const lowerTopic = topic.trim().toLowerCase();
    return recordings
      .filter((recording) => !lowerTopic || recording.topic.includes(lowerTopic) || recording.title.toLowerCase().includes(lowerTopic))
      .sort((a, b) => a.priority - b.priority);
  }, [recordings, topic]);

  const commonRecordings = useMemo(() => [...recordings].sort((a, b) => a.priority - b.priority), [recordings]);
  const nextRecording = useMemo(
    () => commonRecordings.find((recording) => !completed.includes(recording.id)) ?? null,
    [commonRecordings, completed]
  );
  const completedCount = useMemo(
    () => commonRecordings.filter((recording) => completed.includes(recording.id)).length,
    [commonRecordings, completed]
  );

  const completionPercent = useMemo(() => {
    if (!commonRecordings.length) return 0;
    const requiredIds = new Set(commonRecordings.map((recording) => recording.id));
    const done = completed.filter((id) => requiredIds.has(id)).length;
    return Math.round((done / commonRecordings.length) * 100);
  }, [completed, commonRecordings]);

  const modeCopy = learnerType === "new_joiner"
    ? {
        title: "New joiner flow",
        body: nextRecording
          ? `Start with ${nextRecording.id}. Complete and tick it, then Training Desk will move you to the next recording.`
          : "All common recordings are complete for this SAPID."
      }
    : {
        title: "Existing user flow",
        body: "All common SharePoint videos are visible. Use topic search to find a recording, or review the complete catalog."
      };

  const learnerLabel = learnerType === "new_joiner" ? "New Joiner" : "Existing User";

  function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !sapid.trim()) return;
    setLoggedIn(true);
    setAnswer("");
    setEvents([]);
    setEmailStatus("");
    setStatus("Idle");
    setMessage(
      learnerType === "new_joiner"
        ? "Create my sequential new joiner training plan and tell me the first recording to complete."
        : "Show the complete common SharePoint recording library and help me find relevant training by topic."
    );
  }

  function changeUser() {
    setLoggedIn(false);
    setTopic("");
    setAnswer("");
    setEvents([]);
    setEmailStatus("");
    setStatus("Idle");
  }

  const payload = {
    profile: {
      name,
      sapid,
      learner_type: learnerType,
      topic: topic || null,
      completed_recordings: completed
    },
    message,
    conversation_id: sapid ? `${sapid}-${learnerType}` : undefined
  };

  async function runAgent() {
    setBusy(true);
    setAnswer("");
    setEvents([]);
    setStatus("Connecting to agent");
    setEmailStatus("");
    try {
      const response = await fetch(`${API_BASE}/api/agent/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok || !response.body) {
        const detail = await response.text();
        throw new Error(detail || "Agent stream failed");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line);
          if (event.event === "delta") setAnswer((current) => current + event.data.text);
          if (event.event === "tool") setEvents((current) => [...current, event.data]);
          if (event.event === "status") setStatus(event.data.message);
          if (event.event === "done") setStatus("Plan complete");
          if (event.event === "error") throw new Error(event.data.message);
        }
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Agent call failed");
    } finally {
      setBusy(false);
    }
  }

  async function exportWorkbook() {
    const response = await fetch(`${API_BASE}/api/status/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile: payload.profile, summary: answer || message })
    });
    const data = await response.json();
    const filename = data.filename ?? data.path?.split(/[\\/]/).pop();
    if (filename) window.open(`${API_BASE}/api/status/download/${filename}`, "_blank");
  }

  async function emailWorkbook() {
    setEmailStatus("Preparing status workbook");
    const response = await fetch(`${API_BASE}/api/status/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile: payload.profile, summary: answer || message, email_to: "santhoshgupta143@outlook.com" })
    });
    const data = await response.json();
    setEmailStatus(data.email?.sent ? "Email sent to admin" : data.email?.note ?? data.email?.error ?? "Email request completed");
  }

  if (!loggedIn) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <div className="login-copy">
            <h1>Training Desk</h1>
            <p>Sign in with your name, SAPID, and training role to open the correct training workspace.</p>
          </div>
          <form className="login-form" onSubmit={login}>
            <label>
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter learner name" autoFocus />
            </label>
            <label>
              SAPID
              <input value={sapid} onChange={(event) => setSapid(event.target.value)} placeholder="Enter SAPID" />
            </label>
            <div className="mode-switch login-mode" aria-label="Learner type">
              <button type="button" className={learnerType === "new_joiner" ? "active" : ""} onClick={() => setLearnerType("new_joiner")}>
                New Joiner
              </button>
              <button type="button" className={learnerType === "existing_member" ? "active" : ""} onClick={() => setLearnerType("existing_member")}>
                Existing User
              </button>
            </div>
            <div className="login-note">
              {learnerType === "new_joiner"
                ? "You will see all common SharePoint videos, with the next required recording highlighted in sequence."
                : "You will see the full common SharePoint video library for reference and topic-based review."}
            </div>
            <button className="primary-action" type="submit" disabled={!name.trim() || !sapid.trim()}>
              <Icon name="user" size={18} />
              Continue to Training Desk
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <h1>Training Desk</h1>
          <p>Plan onboarding, track recording progress, and route training doubts through an OpenAI Agents SDK workflow.</p>
        </div>
        <div className="stream-state">
          {busy ? <Icon name="loader" className="spin" size={18} /> : <Icon name="radio" size={18} />}
          <span>{status}</span>
        </div>
      </section>

      <section className="workspace-grid">
        <aside className="profile-panel">
          <div className="panel-title">
            <Icon name="user" size={18} />
            <span>Signed in</span>
          </div>
          <div className="user-card">
            <span>{learnerLabel}</span>
            <strong>{name}</strong>
            <small>SAPID {sapid}</small>
          </div>
          <button className="secondary-action" onClick={changeUser} type="button">
            Change user
          </button>
          <label>
            Topic
            <div className="input-with-icon">
              <Icon name="search" size={16} />
              <input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Optional: architecture, support" />
            </div>
          </label>
          <div className="progress-block">
            <div className="progress-copy">
              <span>Completion</span>
              <strong>{completedCount}/{commonRecordings.length} · {completionPercent}%</strong>
            </div>
            <div className="progress-track">
              <span style={{ width: `${completionPercent}%` }} />
            </div>
          </div>
          <div className="mode-detail">
            <strong>{modeCopy.title}</strong>
            <span>{modeCopy.body}</span>
          </div>
          <div className="actions">
            <button onClick={exportWorkbook} disabled={!name || !sapid}>
              <Icon name="download" size={16} />
              Export
            </button>
            <button onClick={emailWorkbook} disabled={!name || !sapid}>
              <Icon name="mail" size={16} />
              Email admin
            </button>
          </div>
          {emailStatus && <p className="email-status">{emailStatus}</p>}
        </aside>

        <section className="agent-panel">
          <div className="panel-title">
            <Icon name="clipboard" size={18} />
            <span>Agent run</span>
          </div>
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} />
          <button className="primary-action" onClick={runAgent} disabled={busy || !name || !sapid || !message}>
            {busy ? <Icon name="loader" className="spin" size={18} /> : <Icon name="send" size={18} />}
            Ask Training Desk
          </button>
          <div className="answer-box">
            {answer ? <pre>{answer}</pre> : <span className="empty">The streamed plan will appear here.</span>}
          </div>
          <div className="event-strip">
            {events.length ? (
              events.map((event, index) => (
                <span key={`${event.name}-${index}`}>
                  <Icon name="check" size={14} />
                  {event.name}
                </span>
              ))
            ) : (
              <span>Tool activity will appear during live runs.</span>
            )}
          </div>
        </section>

        <section className="library-panel">
          <div className="panel-title">
            <Icon name="book" size={18} />
            <span>Common SharePoint recordings</span>
          </div>
          <div className="library-summary">
            <span>{filteredRecordings.length} visible · {commonRecordings.length} total</span>
            <span>{learnerType === "new_joiner" ? "Sequential completion" : "Full library view"}</span>
          </div>
          <div className="recording-list">
            {filteredRecordings.map((recording) => {
              const checked = completed.includes(recording.id);
              const isNext = learnerType === "new_joiner" && nextRecording?.id === recording.id;
              return (
                <article className={isNext ? "recording-row next" : "recording-row"} key={recording.id}>
                  <button
                    className={checked ? "check active" : "check"}
                    onClick={() =>
                      setCompleted((current) =>
                        current.includes(recording.id)
                          ? current.filter((id) => id !== recording.id)
                          : [...current, recording.id]
                      )
                    }
                    aria-label={`Toggle ${recording.title}`}
                  >
                    <Icon name="check" size={17} />
                  </button>
                  <div>
                    <div className="recording-meta-line">
                      <span className={checked ? "status-pill complete" : isNext ? "status-pill next" : "status-pill pending"}>
                        {checked ? "Completed" : isNext ? "Next" : "Pending"}
                      </span>
                    </div>
                    <span className="recording-id">{recording.id}</span>
                    <h2>{recording.title}</h2>
                    <p className="recording-detail">
                      {learnerType === "new_joiner"
                        ? "Complete this in priority order, then tick the status box to move to the next recommended recording."
                        : "Common project training video available for reference, doubt clarification, and refresher review."}
                    </p>
                    <p>{recording.topic} · {recording.duration_minutes} min · {recording.owner}</p>
                  </div>
                  <a href={recording.sharepoint_url} target="_blank" rel="noreferrer" title="Open SharePoint recording">
                    <Icon name="play" size={19} />
                  </a>
                </article>
              );
            })}
          </div>
        </section>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
