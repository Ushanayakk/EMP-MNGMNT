import { useEffect, useMemo, useState } from "react";
import axios from "axios";

const API = "http://localhost:4000";
const panelStyle = { background: "#1e293b", padding: 18, marginBottom: 14, borderRadius: 10 };
const inputStyle = { padding: 9, borderRadius: 6, margin: "4px 8px 8px 0" };
const buttonStyle = { padding: "8px 12px", margin: "4px 6px 4px 0", cursor: "pointer" };

function useFeatureError() {
  const [error, setError] = useState("");
  return [error, setError, error ? <p role="alert" style={{ color: "#fca5a5" }}>{error}</p> : null];
}

function saveCsv(response, filename) {
  const url = URL.createObjectURL(new Blob([response.data], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function AttendanceHistory({ token, admin = false }) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [report, setReport] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [error, setError, errorView] = useFeatureError();
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const load = async () => {
    try {
      setError("");
      const path = admin ? "/admin/attendance/history" : "/attendance/history";
      const response = await axios.get(`${API}${path}`, { headers, params: { month } });
      setReport(response.data);
      if (admin && !selectedUserId && response.data.users?.[0]) {
        setSelectedUserId(response.data.users[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load attendance history.");
    }
  };

  useEffect(() => { load(); }, [month, token, admin]);

  const exportCsv = async () => {
    try {
      setError("");
      const path = admin ? "/admin/attendance/history/export" : "/attendance/history/export";
      const response = await axios.get(`${API}${path}`, { headers, params: { month }, responseType: "blob" });
      saveCsv(response, `attendance-${month}.csv`);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to export attendance.");
    }
  };

  const users = report?.users || [];
  const selected = users.find((user) => user._id === selectedUserId);
  const days = admin ? selected?.days || [] : report?.days || [];
  const summary = admin ? selected?.summary : report?.summary;

  return (
    <section style={panelStyle}>
      <h3>Monthly attendance history</h3>
      <label>
        Month{" "}
        <input aria-label="Attendance month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} style={inputStyle} />
      </label>
      {admin && (
        <label>
          Employee{" "}
          <select aria-label="Employee attendance" value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)} style={inputStyle}>
            {users.map((user) => <option key={user._id} value={user._id}>{user.email}</option>)}
          </select>
        </label>
      )}
      <button style={buttonStyle} onClick={exportCsv}>Export CSV</button>
      {errorView}
      {summary && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "10px 0" }}>
          <b>Present: {summary.present}</b>
          <b>OD: {summary.od}</b>
          <b>Absent: {summary.absent}</b>
          <b>Approved leave: {summary.leave}</b>
        </div>
      )}
      {admin && users.length > 0 && (
        <p style={{ color: "#cbd5e1" }}>
          Monthly totals: {users.length} employees · Present {users.reduce((sum, user) => sum + user.summary.present, 0)} ·
          {" "}OD {users.reduce((sum, user) => sum + user.summary.od, 0)} ·
          {" "}Absent {users.reduce((sum, user) => sum + user.summary.absent, 0)}
        </p>
      )}
      {days.length > 0 ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th align="left">Date</th><th align="left">Status</th><th align="left">Login</th><th align="left">Logout</th></tr></thead>
            <tbody>
              {days.map((day) => (
                <tr key={day.date} style={{ borderTop: "1px solid #475569" }}>
                  <td style={{ padding: 7 }}>{day.date}</td>
                  <td>{day.status}</td>
                  <td>{day.loginTime ? new Date(day.loginTime).toLocaleTimeString() : "-"}</td>
                  <td>{day.logoutTime ? new Date(day.logoutTime).toLocaleTimeString() : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p>{admin && !users.length ? "No employee attendance data." : "Select an employee to see daily history."}</p>}
    </section>
  );
}

export function LeaveCenter({ token, admin = false }) {
  const [leaves, setLeaves] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError, errorView] = useFeatureError();
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const load = async () => {
    try {
      setError("");
      const response = await axios.get(`${API}/leave-requests`, { headers });
      setLeaves(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load leave requests.");
    }
  };
  useEffect(() => { load(); }, [token, admin]);

  const submit = async (event) => {
    event.preventDefault();
    try {
      setError("");
      await axios.post(`${API}/leave-requests`, { startDate, endDate, reason }, { headers });
      setStartDate("");
      setEndDate("");
      setReason("");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to submit leave request.");
    }
  };

  const review = async (leave, status) => {
    const reviewNote = window.prompt(`Optional note for ${status}:`, "") ?? null;
    if (reviewNote === null) return;
    try {
      setError("");
      await axios.put(`${API}/leave-requests/${leave._id}/review`, { status, reviewNote }, { headers });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update leave request.");
    }
  };

  return (
    <section style={panelStyle}>
      <h3>{admin ? "Leave requests" : "Request leave"}</h3>
      {errorView}
      {!admin && (
        <form onSubmit={submit} style={{ marginBottom: 16 }}>
          <label>From <input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} style={inputStyle} /></label>
          <label>To <input required type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} style={inputStyle} /></label>
          <textarea required maxLength={1000} placeholder="Reason" value={reason} onChange={(event) => setReason(event.target.value)} style={{ ...inputStyle, display: "block", width: "min(100%, 520px)", minHeight: 65 }} />
          <button type="submit" style={buttonStyle}>Submit request</button>
        </form>
      )}
      {leaves.length === 0 && <p>No leave requests.</p>}
      {leaves.map((leave) => (
        <article key={leave._id} style={{ ...panelStyle, background: "#0f172a" }}>
          <b>{admin ? leave.user?.email : "Your request"}</b>
          <span style={{ marginLeft: 12, color: leave.status === "approved" ? "#4ade80" : leave.status === "rejected" ? "#fca5a5" : "#fbbf24" }}>{leave.status}</span>
          <p>{new Date(leave.startDate).toLocaleDateString()} – {new Date(leave.endDate).toLocaleDateString()}</p>
          <p>{leave.reason}</p>
          {leave.reviewNote && <p>Review note: {leave.reviewNote}</p>}
          {admin && leave.status === "pending" && (
            <div>
              <button style={buttonStyle} onClick={() => review(leave, "approved")}>Approve</button>
              <button style={buttonStyle} onClick={() => review(leave, "rejected")}>Reject</button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

export function NotificationCenter({ token }) {
  const [items, setItems] = useState([]);
  const [error, setError, errorView] = useFeatureError();
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const load = async () => {
    try {
      setError("");
      const response = await axios.get(`${API}/notifications`, { headers });
      setItems(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load notifications.");
    }
  };
  useEffect(() => { load(); }, [token]);

  const markRead = async (id) => {
    try {
      await axios.put(`${API}/notifications/${id}/read`, {}, { headers });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update notification.");
    }
  };
  const markAllRead = async () => {
    try {
      await axios.put(`${API}/notifications/read-all`, {}, { headers });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update notifications.");
    }
  };

  return (
    <section>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3>Notifications</h3>
        <button style={buttonStyle} onClick={markAllRead}>Mark all read</button>
      </div>
      {errorView}
      {items.length === 0 && <p>No notifications yet.</p>}
      {items.map((item) => (
        <article key={item._id} style={{ ...panelStyle, opacity: item.readAt ? 0.7 : 1 }}>
          <b>{item.title}</b>
          {!item.readAt && <span style={{ color: "#4ade80", marginLeft: 8 }}>New</span>}
          <p>{item.body}</p>
          <small>{new Date(item.createdAt).toLocaleString()} · {item.type}</small>
          {!item.readAt && <button style={buttonStyle} onClick={() => markRead(item._id)}>Mark read</button>}
        </article>
      ))}
    </section>
  );
}

export function AdminDashboard({ token }) {
  const [data, setData] = useState(null);
  const [error, setError, errorView] = useFeatureError();
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  useEffect(() => {
    axios.get(`${API}/admin/dashboard-summary`, { headers })
      .then((response) => setData(response.data))
      .catch((err) => setError(err.response?.data?.message || "Unable to load dashboard summary."));
  }, [headers, token, setError]);

  const chart = (title, values) => {
    const max = Math.max(1, ...Object.values(values));
    return (
      <div style={{ ...panelStyle, flex: "1 1 300px" }}>
        <h3>{title}</h3>
        {Object.entries(values).map(([label, count]) => (
          <div key={label} style={{ margin: "10px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>{label}</span><b>{count}</b></div>
            <div style={{ height: 9, background: "#334155", borderRadius: 8 }}>
              <div style={{ width: `${(count / max) * 100}%`, height: "100%", background: "#38bdf8", borderRadius: 8 }} />
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <section>
      <h3>Today at a glance</h3>
      {errorView}
      {data && (
        <>
          <p>{data.userCount} employees</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {chart("Today's attendance", data.attendance)}
            {chart("Tasks by status", data.tasks)}
          </div>
        </>
      )}
    </section>
  );
}

export function AuditLogPanel({ token }) {
  const [logs, setLogs] = useState([]);
  const [error, setError, errorView] = useFeatureError();
  useEffect(() => {
    axios.get(`${API}/admin/audit-log`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setLogs(response.data))
      .catch((err) => setError(err.response?.data?.message || "Unable to load audit log."));
  }, [token, setError]);
  return (
    <section>
      <h3>Admin audit log</h3>
      {errorView}
      {logs.length === 0 && <p>No admin actions recorded yet.</p>}
      {logs.map((log) => (
        <article key={log._id} style={panelStyle}>
          <b>{log.actorEmail}</b> · {log.action} · {log.targetType}{log.targetId ? ` #${log.targetId}` : ""}
          {log.details && <p>{log.details}</p>}
          <small>{new Date(log.createdAt).toLocaleString()}</small>
        </article>
      ))}
    </section>
  );
}
