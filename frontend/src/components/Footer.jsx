export default function Footer() {
  return (
    <div style={footer}>
      © {new Date().getFullYear()} DRDO | Government of India
    </div>
  );
}

const footer = {
  height: 40,
  background: "#020617",
  color: "white",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  position: "fixed",
  bottom: 0,
  left: 0,
  right: 0,
};
