const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
  task: String,
  date: { type: Date, default: Date.now },
  status: { type: String, default: "Pending" },
  dueDate: { type: Date, default: null },
  priority: { type: String, enum: ["low", "normal", "high"], default: "normal" },
  notes: [{
    text: { type: String, required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    authorEmail: String,
    createdAt: { type: Date, default: Date.now }
  }],
  sender: { type: String, enum: ["admin", "user"] },
  file: {
    originalName: String,
    filename: String,
    path: String
  },
  archived: { type: Boolean, default: false },
  notifyUser: { type: Boolean, default: false },
  notifyAdmin: { type: Boolean, default: false }
});

const attendanceSchema = new mongoose.Schema({
  date: { type: Date, default: Date.now },
  status: { type: String, enum: ["P", "OD", "A"], default: "A" },
  loginTime: { type: Date, default: null },
  logoutTime: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, { _id: false });

const userSchema = new mongoose.Schema({
  email: String,
  password: String,
  role: {
          type: String,
          default: "user"
        },
   // 🔑 Password reset flow
  resetRequested: {
    type: Boolean,
    default: false
  },
  resetRequestedAt: {
  type: Date
},
  forcePasswordChange: {
    type: Boolean,
    default: false
  },
  attendance: [attendanceSchema],
  tasks: [taskSchema]
});

module.exports = mongoose.model("User", userSchema);
