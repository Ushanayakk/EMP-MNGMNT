
import axios from "axios";
import { useEffect, useState } from "react";

export default function ResetRequests() {
  const [users, setUsers] = useState([]);
  const token = localStorage.getItem("token");

  // ✅ correct function name
  const loadRequests = async () => {
    try {
      const res = await axios.get(
        "http://localhost:4000/admin/reset-requests",
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      setUsers(res.data);
    } catch (err) {
      console.error(err);
      alert("Failed to load reset requests");
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const rejectReset = async (id) => {
    if (!window.confirm("Reject password reset request?")) return;

    try {
      await axios.delete(
        `http://localhost:4000/reject-reset/${id}`,
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      loadRequests(); // ✅ correct call
    } catch (err) {
      console.error(err);
      alert("Failed to reject request");
    }
  };

  const approveReset = async (id, newPass) => {
    if (!newPass) {
      alert("Enter new password");
      return;
    }

    try {
      await axios.put(
        `http://localhost:4000/approve-reset/${id}`,
        { password: newPass },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      alert("Password reset successfully");
      loadRequests();
    } catch (err) {
      console.error(err);
      alert("Failed to reset password");
    }
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Password Reset Requests</h2>

      {users.length === 0 && <p>No reset requests</p>}

      {users.map((u) => (
        <div
        key={u._id}
        style={{
          background: "#1e293b",
          padding: 15,
          marginBottom: 10,
          borderRadius: 8
        }}
      >
        <p><b>{u.email}</b></p>

        <p style={{ fontSize: 12, color: "#94a3b8" }}>
          Requested on:{" "}
          {u.resetRequestedAt
            ? new Date(u.resetRequestedAt).toLocaleString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
              })
            : "N/A"}
        </p>

          <input
            type="password"
            placeholder="New password"
            style={{ marginRight: 10 }}
            onChange={(e) => setUsers(prev =>
              prev.map(user =>
                user._id === u._id
                  ? { ...user, newPass: e.target.value }
                  : user
              )
            )
          }
        />

          <button onClick={() => approveReset(u._id, u.newPass)}>
            ✅ Change
          </button>

          <button
            style={{ marginLeft: 10, background: "#ef4444", color: "white" }}
            onClick={() => rejectReset(u._id)}
          >
            ❌ Reject
          </button>
        </div>
      ))}
    </div>
  );
}
