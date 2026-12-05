// import logo from './logo.svg';
// import './App.css';

// function App() {
//   return (
//     <div className="App">
//       <header className="App-header">
//         <img src={logo} className="App-logo" alt="logo" />
//         <p>
//           Edit <code>src/App.js</code> and save to reload.
//         </p>
//         <a
//           className="App-link"
//           href="https://reactjs.org"
//           target="_blank"
//           rel="noopener noreferrer"
//         >
//           Learn React
//         </a>
//       </header>
//     </div>
//   );
// }

// export default App;

import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useState } from "react";

import Login from "./Login";
import Signup from "./Signup";
import Home from "./Home";
import Admin from "./Admin";

import ProtectedRoute from "./ProtectedRoute";
import AdminRoute from "./AdminRoute";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>

        <Route path="/" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/change-password" element={<ChangePassword />} />

        {/* USER PAGE - only logged in users */}
        <Route path="/home" element={
          <ProtectedRoute>
            <Home />
          </ProtectedRoute>
        } />

        {/* ADMIN PAGE - only admin */}
        <Route path="/admin" element={
          <AdminRoute>
            <Admin />
          </AdminRoute>
        } />

      </Routes>
    </BrowserRouter>
  );
}

function ChangePassword() {
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  

  const submit = async () => {
    if (!password) {
      alert("Enter new password");
      return;
    }

    await axios.put(
      "http://localhost:4000/change-password",
      { password },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    alert("Password updated. Please login again.");
    localStorage.clear();
    navigate("/", { replace: true });
  };

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "#0f172a",
      color: "white"
    }}>
      <div style={{ background: "#1e293b", padding: 30, borderRadius: 8 }}>
        <h3>Change Password</h3>
        <input
          type="password"
          placeholder="New password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ padding: 10, width: "100%", marginBottom: 10 }}
        />
        <button onClick={submit} style={{ padding: 10, width: "100%" }}>
          Update Password
        </button>
      </div>
    </div>
  );
}
