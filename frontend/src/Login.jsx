import axios from "axios";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect } from "react";


export default function Login() {
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [showPass, setShowPass] = useState(false);
  useEffect(() => {
  setEmail("");
  setPassword("");
}, []);


  const navigate = useNavigate();

  const validateForm = () => {
    const emailRegex = /^\S+@\S+\.com$/;
    const passwordRegex = /^(?=.*[A-Z])(?=.*[!@#$%^&*]).{6,}$/;
    if(!emailRegex.test(email)){ alert("Enter valid email"); return false; }
    if(!passwordRegex.test(password)){ alert("Password must have 6+ chars, 1 capital & 1 special"); return false; }
    return true;
  };

const handleLogin = async () => {
  if(!validateForm()) return;

  try {
    const res = await axios.post("http://localhost:4000/login", { email, password });
    alert(res.data.message);

    if (res.data.token) {
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("role", res.data.role);
    }

    // 🔐 FORCE PASSWORD CHANGE FLOW
    if (res.data.forceChange) {
        localStorage.setItem("token", res.data.token);
        alert("Password change required");
        navigate("/change-password", { replace: true });
    return;
    }
    else if (res.data.message === "Login Success") {
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("role", res.data.role);

  if (res.data.role === "admin") {
    navigate("/admin");
  } else {
    navigate("/home");
  }
}
  } catch(err) {
    alert("Login Failed");
    console.log(err);
  }
};


  const handleForgot = async () => {
    if(!forgotEmail.includes("@") || !forgotEmail.includes(".com")){ alert("Enter a valid email"); return; }
    try{
      const res = await axios.post("http://localhost:4000/forgot-password", { email: forgotEmail });
      alert(res.data.message);
      setShowForgot(false);
    } catch(err){
  alert("Password reset request sent to admin");
  setShowForgot(false);
}

const handleForgotPassword = async () => {
  try {
    const res = await axios.post("http://localhost:4000/forgot-password", {
      email
    });

    alert(res.data.message);
  } catch (err) {
    if (err.response?.status === 404) {
      alert("❌ User not found");
    } else {
      alert("Server error");
    }
  }
};

  };

  return (
    <div style={page}>
      <div style={card}>
        <h1 style={{color:"#4e1b8bff"}}>Login</h1>
        <input style={input} placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="off" />
        <div style={{ position: "relative", width: "100%" }}>
  <input 
    style={{ ...input, paddingRight: "40px" }}
    type={showPass ? "text" : "password"}
    placeholder="Password" value={password}
    onChange={e=>setPassword(e.target.value)}autoComplete="new-password"/>

  <span 
    onClick={() => setShowPass(!showPass)}
    style={{
      position: "absolute",
      right: "px",
      top: "50%",
      transform: "translateY(-50%)",
      cursor: "pointer",
      fontSize: "18px"
    }}
  >
    {/* {showPass ? "🙈" : "👁️"} */}
  </span>
</div>

        <p style={forgotStyle} onClick={() => setShowForgot(true)}>Forgot Password?</p>
        <button style={btn} onClick={handleLogin}>Login</button>
        <p style={{marginTop:10}}> New User? <Link to="/signup" style={{color:"#4e1b8bff"}}>Signup</Link></p>
      </div>

      {showForgot && (
        <div style={popupBackground}>
          <div style={popupBox}>
            <h3>Enter your email to reset password</h3>
            <input style={input} placeholder="Email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} />
            <div style={{marginTop:20}}>
              <button style={yesBtn} onClick={handleForgot}>Submit</button>
              <button style={noBtn} onClick={() => setShowForgot(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ===== STYLES =====
const page = {
  height: "100vh",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundImage: "url('/bg2.jpg')",
  backgroundSize: "cover",
  backgroundPosition: "center",
  backgroundRepeat: "no-repeat"
};

const card = {
  width: 450,
  minHeight: 400,
  padding: 50,
  borderRadius: 15,
  background: "rgba(255,255,255,0.08)",
  backdropFilter: "blur(10px)",
  color: "white",
  textAlign: "center",
  boxShadow: "0 0 25px rgba(0,0,0,0.5)"
};

const input = {
  width:"100%",
  padding:"12px",
  margin:"10px 0",
  borderRadius:8,
  border:"none",
  outline:"none",
  boxSizing: "border-box"
};

const btn = {
  width:"100%",
  padding:12,
  borderRadius:8,
  border:"none",
  background:"linear-gradient(45deg,#6a11cb,#8e2de2)",
  color:"white",
  fontSize:16,
  cursor:"pointer",
  fontWeight:"bold",
  boxSizing: "border-box"
};

const forgotStyle = {
  color: "#4e1b8bff",
  cursor: "pointer",
  marginTop: 5,
  textDecoration: "underline",
  fontSize: 14
};

const popupBackground = {
  position: "fixed",
  top:0,
  left:0,
  width:"100%",
  height:"100%",
  background:"rgba(0,0,0,0.6)",
  display:"flex",
  justifyContent:"center",
  alignItems:"center"
};

const popupBox = {
  background:"white",
  padding:30,
  borderRadius:10,
  textAlign:"center",
  color:"black",
  width:300
};

const yesBtn = {
  padding:"10px 20px",
  borderRadius:8,
  border:"none",
  background:"red",
  color:"white",
  cursor:"pointer",
  marginRight:10
};

const noBtn = {
  padding:"10px 20px",
  borderRadius:8,
  border:"none",
  background:"gray",
  color:"white",
  cursor:"pointer"
};
