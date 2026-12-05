const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  type: { type: String, required: true },
  title: { type: String, required: true },
  body: { type: String, default: "" },
  readAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model("Notification", notificationSchema);
