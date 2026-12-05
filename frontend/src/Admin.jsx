import { useEffect, useState, useRef } from "react";
import { Route, Routes } from "react-router-dom";
import { useNavigate } from "react-router-dom";

import ResetRequests from "./ResetRequests";
import axios from "axios";
import Header from "./components/Header";
import Footer from "./components/Footer";
import { AdminDashboard, AttendanceHistory, AuditLogPanel, LeaveCenter, NotificationCenter } from "./FeaturePanels";
const HEADER_HEIGHT = 50;
const HEADER_HEIGHT_Content = 0;
const SIDEBAR_WIDTH = 220;
const isTaskOverdue = (dueDate, status) => {
  if (!dueDate || status?.toLowerCase() === "done") return false;
  const due = new Date(dueDate);
  const today = new Date();
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return due < today;
};


export default function Admin() {
  const token = localStorage.getItem("token");
  const userId = JSON.parse(atob(token.split(".")[1])).id;
  const navigate = useNavigate();
  const [activeMessage, setActiveMessage] = useState(null);


  // ---------------- STATE ----------------
  const [users, setUsers] = useState([]);
  const [activeMenu, setActiveMenu] = useState("dashboard");
  const [showDeleteTaskPopup, setShowDeleteTaskPopup] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedTaskFile, setSelectedTaskFile] = useState(null);
  const [selectedTaskFilePreview, setSelectedTaskFilePreview] = useState(null);
  const fileInputRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
  const [attendanceList, setAttendanceList] = useState([]);
  const [expandedUserId, setExpandedUserId] = useState(null);

  // ---------------- MESSAGE / FILE STATES ----------------
const [selectedUser, setSelectedUser] = useState(null);
const [message, setMessage] = useState("");
const [file, setFile] = useState(null);
const [chatUsers, setChatUsers] = useState([]);
const [chatList, setChatList] = useState([]);
const [selectedChatUserId, setSelectedChatUserId] = useState("");
const [chatMessages, setChatMessages] = useState([]);
const [chatInput, setChatInput] = useState("");
  const [chatFile, setChatFile] = useState(null);
  const chatFileInputRef = useRef(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingMessageText, setEditingMessageText] = useState("");
  const [currentChatId, setCurrentChatId] = useState(null);
  // My tasks
  const [myTasks, setMyTasks] = useState([]);
  const [taskFilter, setTaskFilter] = useState("pending");
  const [taskPriorityFilter, setTaskPriorityFilter] = useState("all");
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  const [showAddMyTaskPopup, setShowAddMyTaskPopup] = useState(false);
  const [myTaskText, setMyTaskText] = useState("");
  const [myTaskStatus, setMyTaskStatus] = useState("Pending");
  const [showArchivePopup, setShowArchivePopup] = useState(false);
  const [showRestorePopup, setShowRestorePopup] = useState(false);


  // Popups
  const [showLogoutPopup, setShowLogoutPopup] = useState(false);
  const [showMakeAdminPopup, setShowMakeAdminPopup] = useState(false);
  const [showAssignTaskPopup, setShowAssignTaskPopup] = useState(false);
  const [showDeletePopup, setShowDeletePopup] = useState(false);

  // Selected
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [adminPassword, setAdminPassword] = useState("");
  const [taskText, setTaskText] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskPriority, setTaskPriority] = useState("normal");
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [replyText, setReplyText] = useState("");

  // ---------------- LOAD USERS ----------------
  const showToastMessage = (message) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  };

  const loadUsers = async () => {
    const res = await axios.get("http://localhost:4000/users", {
      headers: { Authorization: `Bearer ${token}` },
    });
    setUsers(res.data);
  };

  const loadChatUsers = async () => {
    try {
      const res = await axios.get("http://localhost:4000/all-users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = res.data || [];
      setChatUsers(data);
      setChatList(data);
      if (!selectedChatUserId && data[0]) {
        setSelectedChatUserId(data[0]._id);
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

  const loadAttendanceReport = async () => {
    try {
      const res = await axios.get("http://localhost:4000/admin/attendance", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAttendanceList(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const clearAdminNotifications = async (userId) => {
    const ids = userId
      ? [userId]
      : users.filter((u) => u.tasks?.some((t) => t.notifyAdmin)).map((u) => u._id);

    await Promise.all(
      ids.map((id) =>
        axios.put(
          `http://localhost:4000/clear-admin-task-notifications/${id}`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        )
      )
    );
    loadUsers();
  };

  // ---------------- LOAD MY TASKS ----------------
  const loadMyTasks = async () => {
    const res = await axios.get("http://localhost:4000/my-tasks", {
      headers: { Authorization: `Bearer ${token}` },
    });
    setMyTasks(res.data);
  };

  //-----------LOAD ALL USERS------------------
  useEffect(() => {
    loadUsers();
    loadChatUsers();
    loadAttendanceReport();

    const interval = setInterval(() => {
      loadUsers();
      loadChatUsers();
      loadAttendanceReport();
      if (selectedChatUserId) {
        loadChatMessages(selectedChatUserId);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [selectedChatUserId]);

  //--------------load all messages----------
  useEffect(() => {
  if (activeMenu === "inbox") {
    loadMessages();
  }
}, [activeMenu]);


 // ---------------- ADD MY TASK (ADMIN SELF TASK) ----------------
const addMyTask = async () => {
  if (!myTaskText) return;

  try {
    await axios.put(
      `http://localhost:4000/assign-task/${userId}`,
      { task: myTaskText, status: "pending", dueDate: taskDueDate || null, priority: taskPriority },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    setShowAddMyTaskPopup(false);
    setMyTaskText("");
    setTaskDueDate("");
    setTaskPriority("normal");
    loadMyTasks();
  } catch (err) {
    showToastMessage(err.response?.data?.message || "Unable to add task");
  }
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
    loadUsers();
    loadMyTasks();
    showToastMessage("Progress note added");
  } catch (err) {
    showToastMessage(err.response?.data?.message || "Unable to add progress note");
  }
};

//---------TASK STATUS CHANGE-----------
const updateMyTaskStatus = async (taskId, status) => {
  await axios.put(
    `http://localhost:4000/update-task/${taskId}`,
    { status: status.toLowerCase() },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  loadMyTasks();
};

//--------Delete Task---------------------------
  const deleteMyTask = async () => {
  if (!selectedTaskId) return;

  await axios.delete(
    `http://localhost:4000/delete-task/${selectedTaskId}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  setShowDeleteTaskPopup(false);
  setSelectedTaskId(null);

  loadMyTasks();
  loadUsers();
};

//----------filter tasks by status----------
const filteredTasks = myTasks.filter((t) => {
  if (taskFilter === "archived") return t.archived;
  return !t.archived && t.status?.toLowerCase() === taskFilter &&
    (taskPriorityFilter === "all" || (t.priority || "normal") === taskPriorityFilter);
})
.sort((a, b) => new Date(b.date) - new Date(a.date));

  //-----------
  const searchedTasks = searchText
  ? filteredTasks.filter((t) =>
      t.task?.toLowerCase().includes(searchText.toLowerCase())
    )
  : filteredTasks;

  // ---------------- LOGOUT ----------------
  const logout = () => {
    localStorage.clear();
    window.location.href = "/";
  };

  // ---------------- DELETE USER ----------------
  const confirmDeleteUser = async () => {
    await axios.delete(
      `http://localhost:4000/delete-user/${selectedUserId}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setShowDeletePopup(false);
    loadUsers();
  };

  // ---------------- UPDATE EMAIL ----------------
  const updateEmail = async (id) => {
    const email = prompt("Enter new email");
    if (!email) return;
    await axios.put(
      `http://localhost:4000/update-email/${id}`,
      { email },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadUsers();
  };

  // ---------------- UPDATE PASSWORD ----------------
  const updatePassword = async (id) => {
    const password = prompt("Enter new password");
    if (!password) return;
    await axios.put(
      `http://localhost:4000/update-password/${id}`,
      { password },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    loadUsers();
  };

  // ---------------- MAKE ADMIN ----------------
  const handleMakeAdmin = async () => {
    const res = await axios.post(
      "http://localhost:4000/verify-admin-password",
      { password: adminPassword },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (res.data.message !== "Verified") {
      alert("Wrong admin password");
      return;
    }

    await axios.put(
      `http://localhost:4000/make-admin/${selectedUserId}`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );

    setShowMakeAdminPopup(false);
    loadUsers();
  };

  // ---------------- ASSIGN TASK ----------------
  const assignTask = async () => {
  if (!taskText) return;

    const formData = new FormData();
    formData.append("task", taskText);
    if (taskDueDate) formData.append("dueDate", taskDueDate);
    formData.append("priority", taskPriority);
    if (selectedTaskFile) formData.append("file", selectedTaskFile);

    try {
      await axios.put(
        `http://localhost:4000/assign-task/${selectedUserId}`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        }
      );

      showToastMessage("Task sent to employee");
      setShowAssignTaskPopup(false);
      setTaskText("");
      setTaskDueDate("");
      setTaskPriority("normal");
      setSelectedTaskFile(null);
      setSelectedTaskFilePreview(null);
      loadUsers();
    } catch (err) {
      showToastMessage(err.response?.data?.message || "Unable to assign task");
    }
};

  //-----------archive task------------------
 const archiveMyTask = async (taskId) => {
  const confirmArchive = window.confirm(
    "Are you sure you want to archive this task?"
  );

  if (!confirmArchive) return;
  await axios.put(
    `http://localhost:4000/user/archive-my-task/${taskId}`,
    {},
    { headers: { Authorization: `Bearer ${token}` } }
  );
  setShowArchivePopup(false);
  loadMyTasks();
};

//--------------------Load message function-------------
const loadMessages = async () => {
  try {
    const res = await axios.get(
      "http://localhost:4000/admin/messages",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setMessages(res.data);
  } catch (err) {
    console.error(err);
    alert("Failed to load messages");
  }
};


//------------------send function from admin to user-------------
const sendToUser = async () => {
  if (!selectedChatUserId || (!chatInput.trim() && !chatFile)) return;

  const formData = new FormData();
  formData.append("userId", selectedChatUserId);
  if (chatInput.trim()) formData.append("text", chatInput.trim());
  if (chatFile) formData.append("file", chatFile);

  await axios.post(
    "http://localhost:4000/admin-send",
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

// -------- EDIT MESSAGE --------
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

// -------- DELETE MESSAGE --------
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

// -------- RESTORE MY TASK --------
const restoreMyTask = async (taskId) => {
  const confirmRestore = window.confirm(
    "Are you sure you want to restore this task?"
  );
  if (!confirmRestore) return;

  await axios.put(
    `http://localhost:4000/restore-my-task/${taskId}`,
    {},
    { headers: { Authorization: `Bearer ${token}` } }
  );

  setShowRestorePopup(false);
  loadMyTasks();
};

//----------search button for filtering users------
const filteredUsers = users.filter((u) => {
  if (!searchText) return true;

  const search = searchText.toLowerCase();

  // email
  if (u.email?.toLowerCase().includes(search)) return true;

  // role
  if (u.role?.toLowerCase().includes(search)) return true;

  // user tasks
  if (u.tasks && u.tasks.length > 0) {
    return u.tasks.some((t) =>
      t.task?.toLowerCase().includes(search)
    );
  }

  return false;
});
const normalUsers = filteredUsers.filter(u => u.role === "user");
const searchedAttendance = attendanceList.filter((user) =>
  !searchText || user.email?.toLowerCase().includes(searchText.toLowerCase())
);
const attendanceCounts = {
  present: attendanceList.filter((user) => user.status === "P").length,
  od: attendanceList.filter((user) => user.status === "OD").length,
  leave: attendanceList.filter((user) => user.status === "Leave").length,
  absent: attendanceList.filter((user) => user.status === "A").length,
};

//----------------File Picker----------------------
const openFilePicker = () => {
  fileInputRef.current.click();
};

const handleFileSelect = (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const fileURL = URL.createObjectURL(file);
  setSelectedTaskFilePreview({
    name: file.name,
    type: file.type,
    url: fileURL,
  });
};

//------------------download file ----------------------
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
  a.download = filePath.split("/").pop(); // filename
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  saveToDownloads(filePath);
};

const openMessage = async (id) => {
  try {
    const res = await axios.get(
      `http://localhost:4000/admin/messages/${id}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    setSelectedMessage(res.data);
  } catch (err) {
    console.error(err);
    alert("Unable to open message");
  }
};

//--------------save the downloaded file------------
const saveToDownloads = (filePath) => {
  const name = filePath.split("/").pop();

  setDownloads((prev) => {
    if (prev.some((d) => d.file === filePath)) return prev;

    return [
      ...prev,
      {
        name,
        file: filePath,
        date: new Date().toISOString(),
      },
    ];
  });
};


  return (
    <><Header/>
    {toast && (
      <div style={toastStyle}>{toast}</div>
    )}
    <div style={page}>
      {/* ---------- SIDEBAR ---------- */}
      <div style={sidebar}>
        <h3>Admin</h3>
        <button style={{ ...btn, background: "#0b7d96", color: "black", fontWeight: "bold" }} onClick={() => setShowAddMyTaskPopup(true)}> + Add New Task</button>
        <button style={activeMenu === "dashboard" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("dashboard")}>Dashboard</button>
        <button
          style={activeMenu === "users" ? activeSideBtn : sideBtn}
          onClick={async () => {
            const hasNewUpdates = users.some((u) => u.tasks?.some((t) => t.notifyAdmin));
            setActiveMenu("users");
            if (hasNewUpdates) {
              await clearAdminNotifications();
            }
          }}
        >
          Users {users.some((u) => u.tasks?.some((t) => t.notifyAdmin)) && <span style={dotStyle}>●</span>}
        </button>
        <button style={activeMenu === "reset-requests" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("reset-requests")}>Password Reset Requests</button>
        <button style={activeMenu === "mytasks" ? activeSideBtn : sideBtn} onClick={() => {setActiveMenu("mytasks");loadMyTasks();}}>My Tasks</button>
        <button style={activeMenu === "files" ? activeSideBtn : sideBtn} onClick={() => {setActiveMenu("files");openFilePicker();}}>Files</button>
        <button style={activeMenu === "downloads" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("downloads")}>Downloads</button>
        <button style={activeMenu === "attendance" ? activeSideBtn : sideBtn} onClick={() => { setActiveMenu("attendance"); loadAttendanceReport(); }}>Attendance</button>
        <button style={activeMenu === "leaves" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("leaves")}>Leave requests</button>
        <button style={activeMenu === "notifications" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("notifications")}>Notifications</button>
        <button style={activeMenu === "audit" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("audit")}>Audit log</button>
        <button style={activeMenu === "inbox" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("inbox")}>Inbox / Messages</button>
        <button style={activeMenu === "archived" ? activeSideBtn : sideBtn} onClick={() => setActiveMenu("archived")}>Archived Tasks</button>
        <button style={logoutBtn} onClick={() => setShowLogoutPopup(true)}>Logout</button>
      </div>
      <input type="file" accept=".pdf,image/*,.docx" ref={fileInputRef} style={{ display: "none" }} onChange={handleFileSelect}/>

{/* ---------- CONTENT ---------- */}
      <div style={content}>
        <h2>Admin Dashboard</h2>
        <input placeholder="Search..." value={searchText} onChange={(e) => setSearchText(e.target.value)}
          style={{
                   width: "100%",
                   padding: "10px",
                   margin: "12px 0",
                   borderRadius: "6px",
                   border: "1px solid #ccc",
                    outline: "none"
                 }}/>
{activeMenu === "dashboard" && <AdminDashboard token={token} />}
{activeMenu === "reset-requests" && (
  <ResetRequests />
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

{activeMenu === "files" && selectedTaskFilePreview && (
  <div style={{ height: "80vh", background: "#1e293b", padding: 10 }}>
    <h3>{selectedTaskFilePreview.name}</h3>

    {selectedTaskFilePreview.type === "application/pdf" && (
      <iframe
        src={selectedTaskFilePreview.url}
        title="PDF Viewer"
        width="100%"
        height="100%"
        style={{ border: "none" }}
      />
    )}

    {selectedTaskFilePreview.type.startsWith("image/") && (
      <img
        src={selectedTaskFilePreview.url}
        alt="preview"
        style={{ maxWidth: "100%", maxHeight: "100%" }}
      />
    )}
  </div>
)}

{/* -------- USERS -------- */}
{activeMenu === "users" &&
  normalUsers.map((u) => (
    <div key={u._id} style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <b>{u.email}</b>
        {u.tasks?.some((t) => t.notifyAdmin) && <span style={dotStyle}>● New update</span>}
      </div>
      <p>Role: {u.role}</p>

      {u.role === "user" && (
        <>
          <button style={btn} onClick={() => {
            setSelectedUserId(u._id);
            setAdminPassword("");
            setShowMakeAdminPopup(true);
          }}>
            Make Admin
          </button>

          <button style={btn} onClick={() => {
            setSelectedUserId(u._id);
            setTaskText("");
            setTaskDueDate("");
            setTaskPriority("normal");
            setSelectedTaskFile(null);
            setShowAssignTaskPopup(true);
          }}>
            Assign Task
          </button>

          <button style={btn} onClick={() => updateEmail(u._id)}>
            Update Email
          </button>

          <button style={btn} onClick={() => updatePassword(u._id)}>
            Update Password
          </button>

          <button style={btn} onClick={() => setExpandedUserId(expandedUserId === u._id ? null : u._id)}>
            Tasks</button>

          <button style={dangerBtn} onClick={() => {
            setSelectedUserId(u._id);
            setShowDeletePopup(true);
          }}>
            Delete
          </button>
        </>
      )}


      {expandedUserId === u._id && u.tasks && u.tasks.length > 0 && (
  <div style={{ marginTop: 10 }}>
    <b>User Tasks</b>

    {u.tasks
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map((t) => (
        <div key={t._id} style={taskBox}>
          <p><b>Task:</b> {t.task}</p>
          <p><b>Status:</b> {t.status}</p>
          <p>Priority: <b>{t.priority || "normal"}</b> · Due: {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "No due date"}{isTaskOverdue(t.dueDate, t.status) ? <strong style={{ color: "#f87171" }}> · Overdue</strong> : null}</p>
          {(t.notes || []).map((note, index) => <p key={`${t._id}-note-${index}`} style={{ color: "#cbd5e1" }}>{note.authorEmail || "Progress"}: {note.text} ({new Date(note.createdAt).toLocaleString()})</p>)}
          {t.notifyAdmin && <p><span style={dotStyle}>●</span> New employee update</p>}
          <p>
            <b>Date:</b>{" "}
            {new Date(t.date).toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>

          <button
            style={btn}
            onClick={() => addTaskNote(t._id)}
          >
            Add progress note
          </button>

          <button
            style={btn}
            onClick={() => {
              const newText = prompt("Edit task", t.task);
              if (!newText) return;
              const existingDueDate = t.dueDate ? new Date(t.dueDate).toLocaleDateString("en-CA") : "";
              const dueDate = prompt("Due date (YYYY-MM-DD, blank to clear)", existingDueDate);
              if (dueDate === null) return;
              const priority = prompt("Priority: low, normal, or high", t.priority || "normal");
              if (!priority) return;
              axios.put(
                `http://localhost:4000/edit-task/${t._id}`,
                { task: newText, dueDate: dueDate || null, priority: priority.toLowerCase() },
                { headers: { Authorization: `Bearer ${token}` } }
              ).then(loadUsers).catch((err) => alert(err.response?.data?.message || "Unable to update task."));
            }}
          >
            ✏ Edit
          </button>

          <button
            style={{ ...btn, background: "#64748b" }}
            onClick={() => archiveMyTask(t._id)}
          >
            📦 Archive
          </button>

          <button
            style={dangerBtn}
            onClick={() => {
              setSelectedTaskId(t._id);
              setShowDeleteTaskPopup(true);
            }}
          >
            🗑 Delete
          </button>
        </div>
      ))}
  </div>
)}
</div>
  ))}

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
              alignSelf: msg.senderId === userId ? "flex-end" : "flex-start",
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
                    background: msg.senderId === userId ? "#22c55e" : "#334155",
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
                {!msg.deleted && msg.senderId === userId && (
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
                  {new Date(msg.date || Date.now()).toLocaleString()}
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
            if (e.key === "Enter") sendToUser();
          }}
        />
        <button style={btn} onClick={sendToUser}>Send</button>
      </div>
    </div>
  </div>
)}


{activeMenu === "downloads" && (
  <>
    <h3>⬇ Downloads</h3>

    {downloads.length === 0 && <p>No downloads yet</p>}

    {downloads.map((d, i) => (
      <div key={i} style={card}>
        <p>{d.name}</p>

        <button
          style={btn}
          onClick={() => window.open(buildFileUrl(d.file))}
        >
          Open
        </button>

        <button
          style={{ ...btn, background: "#22c55e" }}
          onClick={() => downloadFile(d.file)}
        >
          Download Again
        </button>
     </div>
    ))}
  </>
)}

{activeMenu === "attendance" && (
  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
    <section style={{ ...card, padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ margin: "0 0 4px" }}>Today's attendance</h2>
          <span style={{ color: "#94a3b8" }}>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
        </div>
        <button style={btn} onClick={loadAttendanceReport}>Refresh</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 18 }}>
        {[
          ["Present", attendanceCounts.present, "#166534", "#4ade80"],
          ["Out of duty", attendanceCounts.od, "#78350f", "#fbbf24"],
          ["On leave", attendanceCounts.leave, "#1e3a8a", "#93c5fd"],
          ["Absent", attendanceCounts.absent, "#7f1d1d", "#fca5a5"],
        ].map(([label, count, background, color]) => (
          <div key={label} style={{ flex: "1 1 135px", background, padding: 15, borderRadius: 10 }}>
            <div style={{ color: "#cbd5e1", fontSize: 13 }}>{label}</div>
            <strong style={{ display: "block", color, fontSize: 28, marginTop: 5 }}>{count}</strong>
          </div>
        ))}
      </div>
    </section>

    <section style={{ ...card, padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "16px 18px", borderBottom: "1px solid #334155" }}>
        <h3 style={{ margin: 0 }}>Employee check-ins</h3>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
          <thead>
            <tr style={{ color: "#94a3b8", textAlign: "left", background: "#111827" }}>
              <th style={{ padding: 12 }}>Employee</th>
              <th style={{ padding: 12 }}>Status</th>
              <th style={{ padding: 12 }}>Login</th>
              <th style={{ padding: 12 }}>Logout</th>
            </tr>
          </thead>
          <tbody>
            {searchedAttendance.map((user) => {
              const statusColors = { P: "#4ade80", OD: "#fbbf24", Leave: "#93c5fd", A: "#fca5a5" };
              return (
                <tr key={user._id} style={{ borderTop: "1px solid #334155" }}>
                  <td style={{ padding: 12 }}>{user.email}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ color: statusColors[user.status] || "#cbd5e1", background: "#0f172a", padding: "4px 9px", borderRadius: 20 }}>
                      {user.status === "P" ? "Present" : user.status === "OD" ? "Out of duty" : user.status === "Leave" ? "On leave" : "Absent"}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>{user.loginTime ? new Date(user.loginTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                  <td style={{ padding: 12 }}>{user.logoutTime ? new Date(user.logoutTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                </tr>
              );
            })}
            {searchedAttendance.length === 0 && (
              <tr><td colSpan="4" style={{ padding: 20, color: "#94a3b8", textAlign: "center" }}>No employees found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
    <AttendanceHistory token={token} admin />
  </div>
)}
{activeMenu === "leaves" && <LeaveCenter token={token} admin />}
{activeMenu === "notifications" && <NotificationCenter token={token} />}
{activeMenu === "audit" && <AuditLogPanel token={token} />}


{activeMenu === "archived" &&
  myTasks
    .filter((t) => {
      if (!t.archived) return false;
      if (!searchText) return true;

      return t.task
        ?.toLowerCase()
        .includes(searchText.toLowerCase());
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map((t) => (
      <div key={t._id} style={taskBox}>
        <p><b>{t.task}</b></p>
        <p>Status: {t.status}</p>
      </div>
    ))}

{activeMenu === "sendUser" && (
  <>
    <h3>Send Message to User</h3>

    <select onChange={(e) => setSelectedUser(e.target.value)}>
      <option value="">Select User</option>
      {users.map((u) => (
        <option key={u._id} value={u._id}>
          {u.email}
        </option>
      ))}
    </select>

    <textarea
      placeholder="Message"
      value={message}
      onChange={(e) => setMessage(e.target.value)}
    />

    <input type="file" onChange={(e) => setFile(e.target.files[0])} />

    <button onClick={sendToUser}>Send</button>
  </>
)}

        {/* -------- MY TASKS -------- */}
  {activeMenu === "mytasks" && (
          <>
            <div style={{ marginBottom: 10 }}>
              <button style={btn} onClick={() => setTaskFilter("pending")}>Pending</button>
              <button style={btn} onClick={() => setTaskFilter("done")}>Completed</button>
              <button style={btn} onClick={() => setTaskFilter("waiting")}>Waiting</button>
              <button style={btn} onClick={() => setTaskFilter("archived")}>Archived</button>
              <label style={{ marginLeft: 8 }}>Priority{" "}
                <select aria-label="Filter by priority" value={taskPriorityFilter} onChange={(event) => setTaskPriorityFilter(event.target.value)}>
                  <option value="all">All</option>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>
          {/*Task list*/}
            {searchedTasks.map((t) => (
      <div key={t._id} style={taskBox}>
        <p><b>{t.task}</b></p>
        <p>Status: {t.status}</p>
         <p>Priority: <b>{t.priority || "normal"}</b> · Due: {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "No due date"}{isTaskOverdue(t.dueDate, t.status) ? <strong style={{ color: "#f87171" }}> · Overdue</strong> : null}</p>
         {(t.notes || []).map((note, index) => <p key={`${t._id}-note-${index}`} style={{ color: "#cbd5e1" }}>{note.authorEmail || "Progress"}: {note.text}</p>)}
         {taskFilter !== "archived" && (
        <select value={t.status.toLowerCase()} onChange={(e) => updateMyTaskStatus(t._id, e.target.value)}>
           <option value="pending">Pending</option>
           <option value="waiting">Waiting</option>
          <option value="done">Done</option>
        </select>)}
         <button style={btn} onClick={() => addTaskNote(t._id)}>Add progress note</button>
        {taskFilter !== "archived" && (
        <button style={{ ...btn, background: "#64748b" }}onClick={() => archiveMyTask(t._id)}>Archive</button>)}
         {taskFilter === "archived" && (
      <button style={{ ...btn, background: "#22c55e", marginLeft: 8 }} onClick={() => restoreMyTask(t._id)}>Restore</button>
    )}
    <button style={{ ...dangerBtn, marginLeft: 10 }} onClick={() => {setSelectedTaskId(t._id); setShowDeleteTaskPopup(true);}}> Delete</button>
      </div>
    ))}
  </>
)}
      </div>

      {/* ---------- POPUPS ---------- */}
      {showLogoutPopup && (
        <Popup>
          <h3>Logout?</h3>
          <button style={btn} onClick={logout}>Yes</button>
          <button style={btn} onClick={() => setShowLogoutPopup(false)}>Cancel</button>
        </Popup>
      )}

      {showMakeAdminPopup && (
        <Popup>
          <h3>Confirm Admin Password</h3>
          <input
            type="password"
            autoComplete="current-password"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
          />
          <br /><br />
          <button style={btn} onClick={handleMakeAdmin}>Confirm</button>
          <button style={btn} onClick={() => setShowMakeAdminPopup(false)}>Cancel</button>
        </Popup>
      )}

      {showAssignTaskPopup && (
        <Popup>
          <h3>Assign Task</h3>
          <input
            autoComplete="off"
            value={taskText}
            onChange={(e) => setTaskText(e.target.value)}
            placeholder="Task description"
          />
          <label>Due date <input type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} /></label>
          <label>Priority{" "}
            <select value={taskPriority} onChange={(event) => setTaskPriority(event.target.value)}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </label>
          <input
            type="file"
            onChange={(e) => setSelectedTaskFile(e.target.files[0])}
          />
          {selectedTaskFile && (
            <p style={{ marginTop: 8, color: "#cbd5e1" }}>Selected file: {selectedTaskFile.name}</p>
          )}
          <br /><br />
          <button style={btn} onClick={assignTask}>Assign</button>
          <button style={btn} onClick={() => setShowAssignTaskPopup(false)}>Cancel</button>
        </Popup>
      )}

      {showAddMyTaskPopup && (
        <Popup>
          <h3>Add New Task</h3>
          <input style={input} value={myTaskText} onChange={(e) => setMyTaskText(e.target.value)} placeholder="Enter task"/>
          <label>Due date <input type="date" value={taskDueDate} onChange={(event) => setTaskDueDate(event.target.value)} /></label>
          <label>Priority{" "}
            <select value={taskPriority} onChange={(event) => setTaskPriority(event.target.value)}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </label>
          <br /><br />
          <button style={btn} onClick={addMyTask}>Add</button>
          <button style={btn} onClick={() => setShowAddMyTaskPopup(false)}>Cancel</button>
        </Popup>
      )}

      {showDeleteTaskPopup && (
        <Popup>
          <h3>Delete this task?</h3>
          <p>This action cannot be undone.</p>

          <button style={dangerBtn} onClick={deleteMyTask}> Delete</button>
          <button style={btn} onClick={() => setShowDeleteTaskPopup(false)}>Cancel</button>
        </Popup>
      )}

      {showDeletePopup && (
        <Popup>
          <h3>Delete user?</h3>
          <button style={dangerBtn} onClick={confirmDeleteUser}>Delete</button>
          <button style={btn} onClick={() => setShowDeletePopup(false)}>Cancel</button>
        </Popup>
      )}

      {showArchivePopup && (
        <Popup>
          <h3>Archive this task?</h3>
          <p>You can restore it later.</p>
          <button style={btn} onClick={() => archiveMyTask(selectedTaskId)}>Archive</button>
          <button style={btn} onClick={() => setShowArchivePopup(false)}>Cancel</button>
        </Popup>
      )}

      {showRestorePopup && (
        <Popup>
          <h3>Restore this task?</h3> 
          <button style={btn} onClick={() => restoreMyTask(selectedTaskId)}>Restore</button>
          <button style={btn} onClick={() => setShowRestorePopup(false)}>Cancel</button>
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
const taskBox = { background: "#334155", padding: 10, marginBottom: 5, borderRadius: 6 };
const dotStyle = { color: "#22c55e", fontSize: 20, marginLeft: 8, verticalAlign: "middle" };
const toastStyle = {
  position: "fixed",
  top: 80,
  right: 20,
  background: "#16a34a",
  color: "white",
  padding: "10px 16px",
  borderRadius: 8,
  boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
  zIndex: 2000,
  fontWeight: 600,
};

function Popup({ children }) {
  return (
    <div style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.6)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }}>
      <div style={{ background: "white", color: "black", padding: 20, borderRadius: 8 }}>
        {children}
      </div>
    </div>
  );
}
const input = {
  padding: 8,
  width: "90%",
  borderRadius: 4,
  border: "1px solid #ccc",
};

const activeSideBtn = {
  ...sideBtn,
  background: "rgba(123, 121, 121, 0.6)",
  color: "black",
  fontWeight: "bold",
  borderRadius: 6,
};

const unreadStyle = {
  color: "#ffffff",
  fontWeight: "600",
  cursor: "pointer"
};

const readStyle = {
  color: "#9ca3af", // Gmail-like gray
  fontWeight: "400",
  cursor: "pointer"
};
