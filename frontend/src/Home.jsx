import { useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import axios from "axios";
import Header from "./components/Header";
import Footer from "./components/Footer";
import { AttendanceHistory, LeaveCenter, NotificationCenter } from "./FeaturePanels";
const HEADER_HEIGHT = 50;
const HEADER_HEIGHT_Content = 10;
const SIDEBAR_WIDTH = 220;
const isTaskOverdue = (dueDate, status) => {
  if (!dueDate || status?.toLowerCase() === "done") return false;
  const due = new Date(dueDate);
  const today = new Date();
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return due < today;
};

export default function Home() {
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const currentUserId = token ? JSON.parse(atob(token.split(".")[1])).id : null;

  // ---------------- STATES ----------------
  const [activeMenu, setActiveMenu] = useState("mytasks");
  const [searchText, setSearchText] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [tasks, setTasks] = useState([]);
  const [chatUsers, setChatUsers] = useState([]);
  const [selectedChatUserId, setSelectedChatUserId] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatFile, setChatFile] = useState(null);
  const [downloads, setDownloads] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
  const [attendance, setAttendance] = useState({ status: "A", loginTime: null, logoutTime: null });
  const chatFileInputRef = useRef(null);
  const [showLogoutPopup, setShowLogoutPopup] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingMessageText, setEditingMessageText] = useState("");
  const [currentChatId, setCurrentChatId] = useState(null);

  // ---------------- ROLE CHECK ----------------
  useEffect(() => {
    const role = localStorage.getItem("role");
    if (!role) navigate("/");
    if (role === "admin") navigate("/admin");
  }, [navigate]);

  // ---------------- LOAD TASKS ----------------
  const loadTasks = async () => {
    const res = await axios.get("http://localhost:4000/my-tasks", {
      headers: { Authorization: `Bearer ${token}` },
    });
    setTasks(res.data || []);
  };

  const clearUserNotifications = async () => {
    await axios.put(
      "http://localhost:4000/clear-user-task-notifications",
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadTasks();
  };

  // ---------------- LOAD CHAT USERS ----------------
  const loadChatUsers = async () => {
    try {
      const res = await axios.get("http://localhost:4000/all-users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setChatUsers(res.data || []);

      if (!selectedChatUserId && res.data?.[0]) {
        setSelectedChatUserId(res.data[0]._id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadChatMessages = async (recipientId) => {
    if (!recipientId) return;
    try {
      const res = await axios.get("http://localhost:4000/user/chats", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const chat = (res.data || []).find((c) => c.userId === recipientId);
      setChatMessages(chat?.messages || []);
      setCurrentChatId(chat?._id || null);
    } catch (err) {
      console.error(err);
    }
  };

  const loadAttendance = async () => {
    try {
      const res = await axios.get("http://localhost:4000/my-attendance", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAttendance(res.data || { status: "A", loginTime: null, logoutTime: null });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadTasks();
    loadChatUsers();
    loadAttendance();

    const interval = setInterval(() => {
      loadTasks();
      loadChatUsers();
      loadAttendance();
      if (selectedChatUserId) {
        loadChatMessages(selectedChatUserId);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [selectedChatUserId]);

  // ---------------- UPDATE STATUS ----------------
  const updateStatus = async (taskId, status) => {
    await axios.put(
      `http://localhost:4000/update-task/${taskId}`,
      { status },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadTasks();
  };

  // ---------------- ARCHIVE / RESTORE / DELETE ----------------
  const archiveTask = async (id) => {
    await axios.put(
      `http://localhost:4000/user/archive-my-task/${id}`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadTasks();
  };

  const restoreTask = async (id) => {
    await axios.put(
      `http://localhost:4000/restore-my-task/${id}`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadTasks();
  };

  const deleteTask = async (id) => {
    await axios.delete(
      `http://localhost:4000/delete-task/${id}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadTasks();
  };

  const sendChatMessage = async () => {
    if (!selectedChatUserId || (!chatInput.trim() && !chatFile)) return;

    const formData = new FormData();
    formData.append("recipientId", selectedChatUserId);
    if (chatInput.trim()) formData.append("text", chatInput.trim());
    if (chatFile) formData.append("file", chatFile);

    await axios.post(
      "http://localhost:4000/send-message",
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      }
    );

    setChatInput("");
    setChatFile(null);
    loadChatMessages(selectedChatUserId);
  };

  const editMessage = async (messageIndex) => {
    if (!editingMessageText.trim() || !currentChatId) return;

    try {
      await axios.put(
        `http://localhost:4000/edit-message/${currentChatId}/${messageIndex}`,
        { text: editingMessageText },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingMessageId(null);
      setEditingMessageText("");
      loadChatMessages(selectedChatUserId);
    } catch (err) {
      console.error(err);
      alert("Error editing message");
    }
  };

  const deleteMessage = async (messageIndex) => {
    if (!currentChatId) return;

    if (!window.confirm("Are you sure you want to delete this message?")) return;

    try {
      await axios.delete(
        `http://localhost:4000/delete-message/${currentChatId}/${messageIndex}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      loadChatMessages(selectedChatUserId);
    } catch (err) {
      console.error(err);
      alert("Error deleting message");
    }
  };

  const saveToDownloads = (filePath) => {
    const fileName = filePath.split("/").pop();
    setDownloads((prev) => {
      if (!filePath || prev.some((item) => item.file === filePath)) return prev;
      return [...prev, { name: fileName, file: filePath, date: new Date().toISOString() }];
    });
  };

  const buildFileUrl = (filePath) => {
    if (!filePath) return "";
    const cleanPath = filePath.startsWith("/") ? filePath : `/${filePath}`;
    return `http://localhost:4000${cleanPath}`;
  };

  const openAttachmentPreview = (filePath) => {
    if (!filePath) return;
    const fileName = filePath.split("/").pop();
    const fullUrl = buildFileUrl(filePath);
    const type = fileName.toLowerCase().endsWith(".pdf")
      ? "application/pdf"
      : fileName.toLowerCase().match(/\.(jpg|jpeg|png|gif|webp|bmp)$/)
        ? "image/"
        : "file";

    setPreviewFile({ name: fileName, url: fullUrl, type });
    saveToDownloads(filePath);
  };

  const downloadFile = (filePath) => {
    const a = document.createElement("a");
    a.href = buildFileUrl(filePath);
    a.download = filePath.split("/").pop();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    saveToDownloads(filePath);
  };

  const markPresent = async () => {
    await axios.post(
      "http://localhost:4000/attendance/checkin",
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadAttendance();
  };

  const markOutOfDuty = async () => {
    await axios.post(
      "http://localhost:4000/attendance/od",
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadAttendance();
  };

  const markLogout = async () => {
    await axios.post(
      "http://localhost:4000/attendance/checkout",
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadAttendance();
  };

  const addTaskNote = async (taskId) => {
    const text = window.prompt("Add a progress note");
    if (!text?.trim()) return;
    try {
      await axios.post(
        `http://localhost:4000/tasks/${taskId}/notes`,
        { text },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      loadTasks();
    } catch (err) {
      console.error("Unable to add progress note", err);
      alert(err.response?.data?.message || "Unable to add progress note");
    }
  };

  // ---------------- LOGOUT ----------------
  const logout = () => {
    localStorage.clear();
    navigate("/");
  };

  // ---------------- FILTER & SORT ----------------
  const hasUnreadUserTasks = tasks.some((t) => t.notifyUser);
  const filteredTasks = tasks
    .filter(t =>
      t.task?.toLowerCase().includes(searchText.toLowerCase()) &&
      (priorityFilter === "all" || (t.priority || "normal") === priorityFilter)
    )
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const taskFiles = tasks
    .filter((task) => task.file?.path)
    .filter((task) => {
      const query = searchText.toLowerCase();
      return !query || task.file.originalName?.toLowerCase().includes(query) || task.task?.toLowerCase().includes(query);
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));


return (
  <><Header/>
    <div style={page}>
      {/* ---------- SIDEBAR ---------- */}
      <div style={sidebar}>
        <h3>User</h3>

        <button
          style={activeMenu === "mytasks" ? activeSideBtn : sideBtn}
          onClick={async () => {
            setActiveMenu("mytasks");
            if (hasUnreadUserTasks) {
              await clearUserNotifications();
            }
          }}
        >
          My Tasks {hasUnreadUserTasks && <span style={dotStyle}>●</span>}
        </button>
        <button style={activeMenu === "archived" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("archived")}>Archived</button>
        <button style={activeMenu === "attendance" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("attendance")}>Attendance</button>
        <button style={activeMenu === "leaves" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("leaves")}>Leave requests</button>
        <button style={activeMenu === "notifications" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("notifications")}>Notifications</button>
        <button style={activeMenu === "inbox" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("inbox")}>Send</button>
        <button style={activeMenu === "files" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("files")}>Files</button>
        <button style={activeMenu === "downloads" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("downloads")}>Downloads</button>

        <button style={logoutBtn} onClick={() => setShowLogoutPopup(true)}>
          Logout
        </button>
      </div>

      {/* ---------- CONTENT ---------- */}
      <div style={content}>
          {/* SEARCH */}
        <input
          placeholder="Search..."
          autoComplete="off"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          style={search}
        />

        {activeMenu === "attendance" && (
          <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
            <div style={{ flex: "1 1 280px", background: "#111827", borderRadius: 12, padding: 16, border: "1px solid #334155" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <strong>Attendance</strong>
                <span style={{ color: attendance.status === "P" ? "#4ade80" : attendance.status === "OD" ? "#fbbf24" : "#f87171", fontWeight: "bold" }}>
                  {attendance.status || "A"}
                </span>
              </div>
              <div style={{ fontSize: 13, color: "#cbd5e1", marginBottom: 12 }}>
                {attendance.loginTime ? `Login: ${new Date(attendance.loginTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : "No login time"}
                <br />
                {attendance.logoutTime ? `Logout: ${new Date(attendance.logoutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : "No logout time"}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button style={{ padding: "8px 12px", borderRadius: 8, background: "#22c55e", color: "white", border: "none" }} onClick={markPresent}>Present</button>
                <button style={{ padding: "8px 12px", borderRadius: 8, background: "#f59e0b", color: "white", border: "none" }} onClick={markOutOfDuty}>OD</button>
                <button style={{ padding: "8px 12px", borderRadius: 8, background: "#ef4444", color: "white", border: "none" }} onClick={markLogout}>Logout</button>
              </div>
            </div>
          </div>
          <AttendanceHistory token={token} />
          </>
        )}
        {activeMenu === "leaves" && <LeaveCenter token={token} />}
        {activeMenu === "notifications" && <NotificationCenter token={token} />}
        {activeMenu === "files" && (
          <section>
            <h2>Task attachments</h2>
            {taskFiles.length === 0 && <div style={card}>No task attachments found.</div>}
            {taskFiles.map((task) => (
              <article key={task._id} style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <strong>{task.file.originalName || task.file.filename || "Attached file"}</strong>
                  <p style={{ margin: "6px 0", color: "#cbd5e1" }}>{task.task}</p>
                  <small style={{ color: "#94a3b8" }}>Assigned {new Date(task.date).toLocaleDateString()}</small>
                </div>
                <div>
                  <button style={btn} onClick={() => openAttachmentPreview(task.file.path)}>Preview</button>
                  <button style={{ ...btn, background: "#22c55e", color: "white" }} onClick={() => downloadFile(task.file.path)}>Download</button>
                </div>
              </article>
            ))}
          </section>
        )}

        {previewFile && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
            <div style={{ background: "#0f172a", borderRadius: 12, width: "min(90vw, 900px)", maxHeight: "85vh", overflow: "hidden", border: "1px solid #334155" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, borderBottom: "1px solid #334155" }}>
                <strong>{previewFile.name}</strong>
                <button style={btn} onClick={() => setPreviewFile(null)}>Close</button>
              </div>
              <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 12, alignItems: "center", background: "#111827", maxHeight: "70vh", overflow: "auto" }}>
                {previewFile.type === "application/pdf" ? (
                  <iframe src={previewFile.url} title="Attachment preview" style={{ width: "100%", height: "70vh", border: "none" }} />
                ) : previewFile.type.startsWith("image/") ? (
                  <img src={previewFile.url} alt="preview" style={{ maxWidth: "100%", maxHeight: "70vh", borderRadius: 8 }} />
                ) : (
                  <div style={{ color: "#cbd5e1", textAlign: "center" }}>
                    <p>This file type cannot be previewed here.</p>
                    <a href={previewFile.url} target="_blank" rel="noreferrer" style={{ color: "#93c5fd" }}>Open in new tab</a>
                  </div>
                )}
                <button style={{ ...btn, background: "#22c55e", color: "white" }} onClick={() => downloadFile(previewFile.url.replace("http://localhost:4000", ""))}>Download</button>
              </div>
            </div>
          </div>
        )}

        {/* ---------- MY TASKS ---------- */}
        {activeMenu === "mytasks" &&
          <>
          <label style={{ display: "block", marginBottom: 10 }}>Priority{" "}
            <select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
              <option value="all">All</option>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </label>
          {filteredTasks.filter(t => !t.archived).map(t => (
            <div key={t._id} style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <b>{t.task}</b>
                {t.notifyUser && <span style={dotStyle}>● New</span>}
              </div>
              <p>Priority: <b>{t.priority || "normal"}</b> · Due: {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "No due date"}{isTaskOverdue(t.dueDate, t.status) ? <strong style={{ color: "#f87171" }}> · Overdue</strong> : null}</p>
              {(t.notes || []).map((note, index) => <p key={`${t._id}-note-${index}`} style={{ color: "#cbd5e1" }}>{note.authorEmail || "Progress"}: {note.text} ({new Date(note.createdAt).toLocaleString()})</p>)}
              <p>
                Status:
                <select
                  value={t.status}
                  onChange={(e) => updateStatus(t._id, e.target.value)}
                  style={{ marginLeft: 8 }}
                >
                  <option value="pending">Pending</option>
                  <option value="waiting">Waiting</option>
                  <option value="done">Done</option>
                </select>
              </p>
              <p><b>Assigned:</b> {new Date(t.date).toLocaleString()}</p>
              {t.file?.path && (
                <p>
                  <b>Attachment:</b> {t.file.originalName || t.file.filename || "Attached file"}{" "}
                  <button style={btn} onClick={() => openAttachmentPreview(t.file.path)}>Preview</button>
                  <button style={btn} onClick={() => downloadFile(t.file.path)}>Download</button>
                </p>
              )}

              <button style={btn} onClick={() => archiveTask(t._id)}>Archive</button>
              <button style={btn} onClick={() => addTaskNote(t._id)}>Add progress note</button>
              <button style={dangerBtn} onClick={() => deleteTask(t._id)}>Delete</button>
            </div>
          ))}
          </>
        }

        {/* ---------- ARCHIVED ---------- */}
        {activeMenu === "archived" &&
          filteredTasks.filter(t => t.archived).map(t => (
            <div key={t._id} style={card}>
              <b>{t.task}</b>
              <p>Priority: {t.priority || "normal"} · Due: {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "No due date"}</p>
              <p>{new Date(t.date).toLocaleString()}</p>

              <button style={btn} onClick={() => restoreTask(t._id)}>Restore</button>
              <button style={dangerBtn} onClick={() => deleteTask(t._id)}>Delete</button>
            </div>
          ))}

        {/* ---------- INBOX / CHAT ---------- */}
        {activeMenu === "inbox" && (
          <div style={{ display: "flex", height: "70vh", background: "#0f172a", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ width: 260, background: "#111827", borderRight: "1px solid #334155", padding: 10 }}>
              <h3 style={{ margin: "0 0 12px" }}>Chats</h3>
              {chatUsers.map((user) => (
                <button
                  key={user._id}
                  onClick={() => {
                    setSelectedChatUserId(user._id);
                    loadChatMessages(user._id);
                  }}
                  style={{
                    ...sideBtn,
                    background: selectedChatUserId === user._id ? "#1e293b" : "transparent",
                    borderRadius: 8,
                    marginBottom: 6,
                    textAlign: "left",
                  }}
                >
                  {user.email}
                </button>
              ))}
            </div>

            <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "#1e293b" }}>
              <div style={{ padding: 12, borderBottom: "1px solid #334155", fontWeight: "bold" }}>
                {chatUsers.find((u) => u._id === selectedChatUserId)?.email || "Select a chat"}
              </div>

              <div style={{ flex: 1, padding: 12, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                {chatMessages.length === 0 && <p>No messages yet.</p>}
                {chatMessages.map((msg, index) => (
                  <div
                    key={index}
                    style={{
                      alignSelf: msg.senderId === currentUserId ? "flex-end" : "flex-start",
                    }}
                  >
                    {editingMessageId === index ? (
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          value={editingMessageText}
                          onChange={(e) => setEditingMessageText(e.target.value)}
                          style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "1px solid #64748b" }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") editMessage(index);
                            if (e.key === "Escape") {
                              setEditingMessageId(null);
                              setEditingMessageText("");
                            }
                          }}
                        />
                        <button style={{ ...btn, background: "#22c55e", color: "white", padding: "6px 10px" }} onClick={() => editMessage(index)}>Save</button>
                        <button style={{ ...btn, background: "#ef4444", color: "white", padding: "6px 10px" }} onClick={() => { setEditingMessageId(null); setEditingMessageText(""); }}>Cancel</button>
                      </div>
                    ) : (
                      <>
                        <div
                          style={{
                            background: msg.senderId === currentUserId ? "#22c55e" : "#334155",
                            color: "white",
                            padding: "8px 12px",
                            borderRadius: 12,
                            maxWidth: "70%",
                            wordWrap: "break-word",
                            wordBreak: "break-word",
                            overflowWrap: "break-word",
                          }}
                        >
                          {msg.deleted ? (
                            <em style={{ color: "#cbd5e1" }}>{msg.text}</em>
                          ) : (
                            <>
                              {msg.text}
                              {msg.edited && <span style={{ fontSize: 11, color: "#cbd5e1", marginLeft: 6 }}>(edited)</span>}
                            </>
                          )}
                        </div>
                        {!msg.deleted && msg.senderId === currentUserId && (
                          <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                            <button
                              style={{ ...btn, padding: "2px 6px", fontSize: 11, background: "#0ea5e9", color: "white" }}
                              onClick={() => {
                                setEditingMessageId(index);
                                setEditingMessageText(msg.text);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              style={{ ...btn, padding: "2px 6px", fontSize: 11, background: "#ef4444", color: "white" }}
                              onClick={() => deleteMessage(index)}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                        {msg.file && (
                          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                            <div style={{ background: "rgba(255,255,255,0.08)", color: "white", borderRadius: 8, padding: "8px 10px", maxWidth: 220 }}>
                              <div style={{ fontWeight: 600, marginBottom: 4 }}>{msg.file.split("/").pop()}</div>
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                <button
                                  style={{ ...btn, padding: "4px 8px", fontSize: 12, background: "#0ea5e9", color: "white" }}
                                  onClick={() => openAttachmentPreview(msg.file)}
                                >
                                  Preview
                                </button>
                                <button
                                  style={{ ...btn, padding: "4px 8px", fontSize: 12, background: "#22c55e", color: "white" }}
                                  onClick={() => downloadFile(msg.file)}
                                >
                                  Download
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                        <div style={{ fontSize: 10, color: "#cbd5e1", marginTop: 4 }}>
                          {new Date(msg.date || msg.createdAt || Date.now()).toLocaleString()}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              <input
                ref={chatFileInputRef}
                type="file"
                hidden
                onChange={(e) => setChatFile(e.target.files[0])}
              />

              <div style={{ padding: 12, borderTop: "1px solid #334155", display: "flex", gap: 8, alignItems: "center" }}>
                {chatFile && <span style={{ color: "#cbd5e1", fontSize: 12 }}>📎 {chatFile.name}</span>}
                <button
                  style={{ ...btn, background: "#334155", color: "white" }}
                  onClick={() => chatFileInputRef.current?.click()}
                >
                  📎
                </button>
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type a message..."
                  style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: "1px solid #64748b" }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendChatMessage();
                  }}
                />
                <button style={btn} onClick={sendChatMessage}>Send</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {activeMenu === "downloads" && (
        <div style={{ marginLeft: "20px", width: "calc(100% - 40px)" }}>
          <h3>⬇ Downloads</h3>
          {downloads.length === 0 && <p>No downloads yet</p>}

          {downloads.map((d, i) => (
            <div key={i} style={card}>
              <p>{d.name}</p>
              <button style={btn} onClick={() => openAttachmentPreview(d.file)}>Open</button>
              <button style={{ ...btn, background: "#22c55e", color: "white" }} onClick={() => downloadFile(d.file)}>Download</button>
            </div>
          ))}
        </div>
      )}

      {/* ---------- LOGOUT POPUP ---------- */}
      {showLogoutPopup && (
        <Popup>
          <h3>Logout?</h3>
          <button style={btn} onClick={logout}>Yes</button>
          <button style={btn} onClick={() => setShowLogoutPopup(false)}>Cancel</button>
        </Popup>
      )}
      
    </div><Footer/></>
  );
}

/* ---------------- STYLES ---------------- */
const page = { display: "flex", minHeight: "100vh", background: "#0f172a", paddingTop: HEADER_HEIGHT, color: "white" };
const sidebar = { width: 220, padding: 20, background: "#020617", position: "fixed", top: HEADER_HEIGHT, height: `calc(100vh - ${HEADER_HEIGHT}px)`, overflowY: "auto" };
const content = { marginLeft: SIDEBAR_WIDTH + 30,marginTop: HEADER_HEIGHT_Content, padding: 20,width: `calc(100% - ${SIDEBAR_WIDTH}px)`,minHeight: `calc(100vh - ${HEADER_HEIGHT}px)`,};
const sideBtn = { width: "100%", padding: 10, background: "none", color: "white", border: "none", textAlign: "left" };
const logoutBtn = { ...sideBtn, background: "crimson", marginTop: 20 };
const card = { background: "#1e293b", padding: 15, marginBottom: 10, borderRadius: 8 };
const btn = { marginRight: 5, padding: "5px 10px" };
const dangerBtn = { ...btn, background: "red", color: "white" };
const search = { width: "100%", padding: 10, marginBottom: 15, borderRadius: 6 };
const sendBox = { marginTop: 20, padding: 10, background: "#020617", borderRadius: 6 };
const input = { width: "100%", padding: 8, marginBottom: 10 };
const dotStyle = { color: "#22c55e", fontSize: 20, marginLeft: 8, verticalAlign: "middle" };

function Popup({ children }) {
  return (
    <div style={{
      position: "fixed", inset: 0,
      background: "rgba(0,0,0,0.6)",
      display: "flex", alignItems: "center", justifyContent: "center"
    }}>
      <div style={{ background: "white", color: "black", padding: 20, borderRadius: 8 }}>
        {children}
      </div>
    </div>
  );
}

const activeSideBtn = {
  ...sideBtn,
  background: "rgba(123, 121, 121, 0.6)",
  color: "black",
  fontWeight: "bold",
  borderRadius: 6,
};
