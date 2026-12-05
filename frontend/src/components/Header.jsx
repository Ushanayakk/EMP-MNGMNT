 import React, { useEffect, useState } from "react"; 
import "./Header.css";

export default function Header() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const day = time.toLocaleDateString("en-IN", { weekday: "long" });
  const date = time.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const clock = time.toLocaleTimeString("en-IN");

  // 🎉 Special days (you can add more)
  const specialDays = {
    "02-10": "Gandhi Jayanthi 🇮🇳",
    "15-08": "Independence Day 🇮🇳",
    "26-01": "Republic Day",
  };

  const todayKey = time.toLocaleDateString("en-GB").slice(0, 5) .replace("/", "-");
  const todaySpecial = specialDays[todayKey] || "Serving the Nation with Pride 🇮🇳";

  return (
    <div style={header}>
      {/* LEFT – Indian Flag */}
      <img
        src="/india-flag.jpg"
        alt="India Flag"
        style={logo}
      />

      {/* CENTER – Moving Text */}
      <div style={marqueeContainer}>
        <div style={marqueeText} className="marquee">
          📅 {day}, {date} | ⏰ {clock} | 🎉 {todaySpecial}
        </div>
      </div>

      {/* RIGHT – DRDO Logo */}
      <img
        src="/drdo-logo.png"
        alt="DRDO Logo"
        style={logo}
      />
    </div>
  );
}

/* ---------------- STYLES ---------------- */
const header = {
  height: 70,
  background: "#110331",
  display: "flex",
  alignItems: "center",
  padding: "0 30px",
  color: "white",
  position: "fixed",
  top: 0,
  left: 0,
  right: 0,
  zIndex: 1000,
};

const logo = {
  height: 50,
};

const marqueeContainer = {
  flex: 1,
  overflow: "hidden",
  whiteSpace: "nowrap",
  margin: "0 20px",
};

const marqueeText = {
  display: "inline-block",
  paddingLeft: "100%",
};
