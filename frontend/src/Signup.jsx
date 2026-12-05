
//-------------------------------------------------------------

import axios from "axios";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect } from "react";


export default function Signup() {
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
  setEmail("");
  setPassword("");
}, []);


   const validateForm = () => {
    const emailRegex = /^\S+@\S+\.com$/;
    const passwordRegex = /^(?=.*[A-Z])(?=.*[!@#$%^&*]).{6,}$/;

    if(!emailRegex.test(email)){
      alert("Enter valid email (must contain @ and .com)");
      return false;
    }

    if(!passwordRegex.test(password)){
      alert("Password must be at least 6 characters with One Capital & One Special character");
      return false;
    }

    return true;
  };


  const handleSignup = async () => {
    if(!validateForm()) return;

    try{
      const res = await axios.post("http://localhost:4000/signup",{email,password});
      alert(res.data.message);
      if(res.data.message === "Signup Success") navigate("/home");
    }
    catch(err){
      alert("Signup Failed Or Server Error");
      console.log(err);
    }
  };

  return (
    <div style={page}>
      <div style={card}>
        <h2 style={{color:"#4e1b8bff"}}>Create Account</h2>

        <input style={input} placeholder="Enter your Email"
          onChange={e=>setEmail(e.target.value)} autoComplete="off"/>

        <input style={input} type="password" placeholder="Password"
          onChange={e=>setPassword(e.target.value)} autoComplete="new-password" />

        <button style={btn} onClick={handleSignup}>Signup</button>

        <p style={{marginTop:10}}>
          Already user? <Link to="/" style={{color:"#4e1b8bff"}}>Login</Link>
        </p>
      </div>
    </div>
  );
}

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
  width: 450,           // wider box
  minHeight: 400,       // taller box
  padding: 50,          // more space inside
  borderRadius: 15,
  background: "rgba(255,255,255,0.08)",
  backdropFilter: "blur(10px)",
  color: "white",
  textAlign: "center",
  boxShadow: "0 0 25px rgba(0,0,0,0.5)"
};

const input = {
  width:"90%",
  padding:10,
  margin:"10px 0",
  borderRadius:8,
  border:"none",
  outline:"none"
};

const btn = {
  width:"95%",
  padding:10,
  borderRadius:8,
  border:"none",
  background:"#4e1b8bff",
  color:"white",
  fontSize:16,
  cursor:"pointer",
  fontWeight:"bold"
};
