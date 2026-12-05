// backend/server.js
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const Message = require("./models/Message");
const LeaveRequest = require("./models/LeaveRequest");
const Notification = require("./models/Notification");
const AuditLog = require("./models/AuditLog");
const authenticate = require("./middleware/authenticate");


const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const upload = multer({ storage });

const authMiddleware = (req, res, next) => {
const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, role, email ... }
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

const User = require("./models/User"); // make sure you have User model
const app = express();
app.use(express.json());
app.use(cors());
app.use("/uploads", express.static(uploadDir));

const JWT_SECRET = "SECRET_KEY_123";

async function normalizeLegacyTaskSenders() {
  const users = await User.collection.find(
    { "tasks.sender": { $type: "array" } },
    { projection: { tasks: 1 } }
  ).toArray();
  const operations = [];

  users.forEach((user) => {
    const set = {};
    const unset = {};
    (user.tasks || []).forEach((task, index) => {
      if (!Array.isArray(task.sender)) return;
      const sender = task.sender.find((value) => value === "admin" || value === "user");
      if (sender) set[`tasks.${index}.sender`] = sender;
      else unset[`tasks.${index}.sender`] = "";
    });
    if (Object.keys(set).length || Object.keys(unset).length) {
      const update = {};
      if (Object.keys(set).length) update.$set = set;
      if (Object.keys(unset).length) update.$unset = unset;
      operations.push({ updateOne: { filter: { _id: user._id }, update } });
    }
  });

  if (operations.length) {
    await User.collection.bulkWrite(operations, { ordered: false });
  }
  return operations.length;
}

// ---------------- CONNECT MONGO ----------------
mongoose
  .connect("mongodb://127.0.0.1:27017/authDB")
  .then(async () => {
    try {
      const migratedUsers = await normalizeLegacyTaskSenders();
      console.log("Mongo Connected");
      if (migratedUsers) {
        console.log(`Normalized legacy task sender values for ${migratedUsers} users`);
      }
      app.listen(4000, () => console.log("Server running on port 4000"));
    } catch (err) {
      console.error("Failed to normalize legacy task sender values:", err);
      process.exitCode = 1;
    }
  })
  .catch((err) => {
    console.error("Mongo connection failed:", err);
    process.exitCode = 1;
  });

// ---------------- MIDDLEWARE ----------------
function auth(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token provided" });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
}

function admin(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Access denied" });
  next();
}

async function notifyUsers(userIds, actorId, type, title, body = "") {
  const recipients = [...new Set(userIds.map((id) => id?.toString()).filter((id) => id && id !== actorId?.toString()))];
  if (!recipients.length) return;
  await Notification.insertMany(recipients.map((recipient) => ({
    recipient,
    actor: actorId || null,
    type,
    title,
    body
  })));
}

async function notifyRole(role, actorId, type, title, body = "") {
  const users = await User.find({ role }).select("_id");
  await notifyUsers(users.map((user) => user._id), actorId, type, title, body);
}

async function recordAdminAction(req, action, targetType, targetId, details = "") {
  const user = await User.findById(req.user.id).select("email");
  await AuditLog.create({
    actor: req.user.id,
    actorEmail: user?.email || req.user.email || "Unknown",
    action,
    targetType,
    targetId: targetId?.toString() || "",
    details
  });
}

function parseDueDate(value) {
  if (!value) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) || localDateKey(date) !== value ? undefined : date;
}

// ---------------- SIGNUP ----------------
app.post("/signup", async (req, res) => {
  const { email, password } = req.body;

  const exists = await User.findOne({ email });
  if (exists) return res.json({ message: "User already exists" });

  const hash = await bcrypt.hash(password, 10);

  const user = new User({
    email,
    password: hash,
    role: "user",
  });

  await user.save();
  res.json({ message: "Signup Success" });
});

// ---------------- LOGIN ----------------
app.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid password" });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email },
      "SECRET_KEY_123",
      { expiresIn: "1d" }
    );

    if (user.forcePasswordChange) {
      return res.json({
        message: "Change password required",
        forceChange: true,
        token,
        role: user.role
      });
    }

    // ✅ Normal login
    res.json({
      message: "Login Success",
      token,
      role: user.role
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});


// ---------------- USER RESET REQUEST ----------------
app.post("/forgot-password", async (req, res) => {
  const { email } = req.body;

  const user = await User.findOne({ email });
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  user.resetRequested = true;
  user.resetRequestedAt = new Date(); // store time
  await user.save();

  res.json({
    message: `Password reset request sent to admin for ${email}`
  });
});

// ---------------- GET RESET REQUESTS ----------------
app.get("/admin/reset-requests", authenticate, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const users = await User.find({ resetRequested: true })
    .select("email resetRequested");

  res.json(users);
});

//--------------admin reply->append to same chat----------------
app.post("/admin/messages/reply", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { chatId, replyText } = req.body;

    if (!chatId || !replyText) {
      return res.status(400).json({ message: "Missing data" });
    }

    const chat = await Message.findById(chatId);

    if (!chat) {
      return res.status(404).json({ message: "Chat not found" });
    }

    chat.messages.push({
      sender: "admin",
      text: replyText,
      createdAt: new Date()
    });

    chat.updatedAt = new Date();
    await chat.save();
    const recipientId = chat.fromUserId?.toString() === req.user.id
      ? chat.to?.toString()
      : chat.fromUserId?.toString();
    await notifyUsers([recipientId], req.user.id, "message", "New message", replyText);
    await recordAdminAction(req, "reply_to_message", "message", chatId);

    res.json({ message: "Reply sent", chat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});


//-------------admin sets new password----------
app.post("/admin/reset-password", authenticate, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const { userId, newPassword } = req.body;

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await User.findByIdAndUpdate(userId, {
    password: hashedPassword,
    resetRequested: false,
    forcePasswordChange: true
  });
  await recordAdminAction(req, "reset_user_password", "user", userId);

  res.json({ message: "Password reset successfully" });
});

//---------------password reset approval-----------------
app.put("/approve-reset/:id", auth, admin, async (req, res) => {
  const { password } = req.body;

  if (!password) {
    return res.status(400).json({ message: "Password required" });
  }

  const hash = await bcrypt.hash(password, 10);

  await User.findByIdAndUpdate(req.params.id, {
    password: hash,
    resetRequested: false,
    forcePasswordChange: true, // ⭐ THIS FIXES LOGIN
  });
  await recordAdminAction(req, "approve_password_reset", "user", req.params.id);

  res.json({ message: "Password reset successful" });
});



// ----------------Reject password reset request------------
app.delete("/reject-reset/:id", auth, admin, async (req, res) => {
  const { id } = req.params;

  await User.findByIdAndUpdate(id, {
    resetRequested: false
  });
  await recordAdminAction(req, "reject_password_reset", "user", id);

  res.json({ message: "Reset request rejected" });
});


//----------------user-change password after login------------
app.put("/change-password", auth, async (req, res) => {
  const { password } = req.body;

  const hash = await bcrypt.hash(password, 10);

  await User.findByIdAndUpdate(req.user.id, {
    password: hash,
    forcePasswordChange: false
  });

  res.json({ message: "Password updated successfully" });
});

// ---------------- ADMIN ROUTES ----------------
app.get("/users", auth, admin, async (req, res) => {
  const users = await User.find();
  res.json(users);
});

//-------------------make admin---------------
app.put("/make-admin/:id", auth, admin, async (req, res) => {
  await User.findByIdAndUpdate(req.params.id, { role: "admin" });
  await recordAdminAction(req, "promote_user", "user", req.params.id);
  res.json({ message: "User promoted to Admin" });
});

//--------------------delete user-----------------------
app.delete("/delete-user/:id", auth, admin, async (req, res) => {
  const user = await User.findById(req.params.id).select("email");
  await User.findByIdAndDelete(req.params.id);
  await recordAdminAction(req, "delete_user", "user", req.params.id, user?.email || "");
  res.json({ message: "User Deleted Successfully" });
});

app.delete("/delete-task/:taskId", authMiddleware, async (req, res) => {
  const { taskId } = req.params;

  const taskOwner = await User.findOne({ "tasks._id": taskId });
  if (!taskOwner) return res.status(404).json({ message: "Task not found" });
  if (req.user.role !== "admin" && taskOwner._id.toString() !== req.user.id) {
    return res.status(403).json({ message: "Access denied" });
  }
  await User.updateOne({ _id: taskOwner._id }, { $pull: { tasks: { _id: taskId } } });
  if (req.user.role === "admin") await recordAdminAction(req, "delete_task", "task", taskId);

  res.json({ message: "Task deleted" });
});

//----------------update email--------------------
app.put("/update-email/:id", auth, admin, async (req, res) => {
  const { email } = req.body;
  await User.findByIdAndUpdate(req.params.id, { email });
  await recordAdminAction(req, "update_user_email", "user", req.params.id, email || "");
  res.json({ message: "Email Updated Successfully" });
});

//---------------update password-----------------
app.put("/update-password/:id", auth, admin, async (req, res) => {
  const { password } = req.body;
  const hash = await bcrypt.hash(password, 10);
  await User.findByIdAndUpdate(req.params.id, { password: hash });
  await recordAdminAction(req, "update_user_password", "user", req.params.id);
  res.json({ message: "Password Updated Successfully" });
});

//-----------------verify admin password---------------------
app.post("/verify-admin-password", auth, admin, async (req, res) => {
  const { password } = req.body;
  const user = await User.findById(req.user.id);

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.json({ message: "Wrong Password" });

  res.json({ message: "Verified" });
});

//-----------------Admin assign tasks--------------------

app.put("/assign-task/:id", auth, admin, upload.single("file"), async (req, res) => {
    const { task, dueDate, priority } = req.body;
    if (!task || !task.trim()) return res.status(400).json({ message: "Task description is required" });
    if (priority && !["low", "normal", "high"].includes(priority)) {
      return res.status(400).json({ message: "Invalid task priority" });
    }
    const parsedDueDate = dueDate === undefined ? undefined : parseDueDate(dueDate);
    if (dueDate !== undefined && parsedDueDate === undefined) {
      return res.status(400).json({ message: "Due date must use YYYY-MM-DD format" });
    }
    const fileData = req.file
      ? {
          originalName: req.file.originalname,
          filename: req.file.filename,
          path: `/uploads/${req.file.filename}`,
        }
      : null;

    const assignedUser = await User.findById(req.params.id);
    if (!assignedUser) return res.status(404).json({ message: "User not found" });
    assignedUser.tasks.push({
      task: task.trim(),
      status: "pending",
      dueDate: parsedDueDate || null,
      priority: priority || "normal",
      sender: "admin",
      file: fileData,
      date: new Date(),
      notifyUser: true,
      notifyAdmin: false,
    });
    await assignedUser.save();
    await notifyUsers([req.params.id], req.user.id, "task", "New task assigned", task.trim());
    await recordAdminAction(req, "assign_task", "task", req.params.id, task.trim());
    res.json({ message: "Task + file sent" });
  }
);

app.get("/all-users", auth, async (req, res) => {
  try {
    const users = await User.find({}, "_id email role").sort({ email: 1 });
    const currentUserId = req.user.id;
    res.json(users.filter((user) => user._id.toString() !== currentUserId));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/user/chats", auth, async (req, res) => {
  try {
    const chats = await Message.find({
      $or: [{ fromUserId: req.user.id }, { to: req.user.id }],
    }).sort({ updatedAt: -1 });

    const users = await User.find({}, "_id email");
    const userMap = new Map(users.map((u) => [u._id.toString(), u.email]));

    const formatted = chats.map((chat) => {
      const otherId = chat.fromUserId && chat.fromUserId.toString() === req.user.id
        ? chat.to?.toString()
        : chat.fromUserId?.toString();

      return {
        _id: chat._id,
        userId: otherId,
        email: otherId ? (userMap.get(otherId) || chat.fromUserEmail || "Unknown user") : "Admin",
        messages: chat.messages || [],
        updatedAt: chat.updatedAt || chat.createdAt,
      };
    });

    const unique = [];
    const seen = new Set();
    formatted.forEach((chat) => {
      if (chat.userId && seen.has(chat.userId)) return;
      if (chat.userId) seen.add(chat.userId);
      unique.push(chat);
    });

    res.json(unique);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// User inbox - messages/files sent by admin
app.get("/user-messages", authenticate, async (req, res) => {
  try {
    const messages = await Message.find({
      to: req.user.id,
    }).sort({ createdAt: -1 });

    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

//------------------Get Inbox messages-----------------------
app.get("/admin/messages", authenticate, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const messages = await Message.find()
    .sort({ createdAt: -1 });

  res.json(messages);
});

app.get("/admin/messages/:id", authenticate, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const message = await Message.findById(req.params.id);

    if (!message) {
      return res.status(404).json({ message: "Message not found" });
    }

    // mark as read
    message.read = true;
    await message.save();

    res.json(message);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/send-message", auth, upload.single("file"), async (req, res) => {
  try {
    const { recipientId, text, message } = req.body;
    const content = text || message;

    if (!recipientId || (!content && !req.file)) {
      return res.status(400).json({ message: "Recipient and message are required" });
    }

    const senderId = req.user.id;
    const senderUser = await User.findById(senderId);
    const senderEmail = req.user.email || senderUser?.email || "Unknown";
    const senderRole = req.user.role || "user";

    const chat = await Message.findOne({
      $or: [
        { fromUserId: senderId, to: recipientId },
        { fromUserId: recipientId, to: senderId },
      ],
    });

    const filePath = req.file ? `/uploads/${req.file.filename}` : null;
    const newMessage = {
      senderId: senderId,
      sender: senderRole === "admin" ? "admin" : "user",
      text: content || "",
      file: filePath || undefined,
      date: new Date(),
    };

    if (chat) {
      chat.messages.push(newMessage);
      chat.read = false;
      chat.fromUserEmail = chat.fromUserEmail || senderEmail;
      await chat.save();
      await notifyUsers([recipientId], req.user.id, "message", "New message", content || "File attachment");
      return res.json({ message: "Message sent", chat });
    }

    const newChat = new Message({
      fromUserId: senderId,
      fromUserEmail: senderEmail,
      to: recipientId,
      messages: [newMessage],
      read: false,
    });

    await newChat.save();
    await notifyUsers([recipientId], req.user.id, "message", "New message", content || "File attachment");
    res.json({ message: "Message sent", chat: newChat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/send-to-admin", auth, upload.single("file"), async (req, res) => {
  try {
    const admin = await User.findOne({ role: "admin" });
    if (!admin) return res.status(404).json({ message: "Admin not found" });

    const senderUser = await User.findById(req.user.id);
    const senderEmail = req.user.email || senderUser?.email || "Unknown";

    const { text, message } = req.body;
    const content = text || message;
    if (!content && !req.file) {
      return res.status(400).json({ message: "Message is required" });
    }

    const chat = await Message.findOne({
      $or: [
        { fromUserId: req.user.id, to: admin._id },
        { fromUserId: admin._id, to: req.user.id },
      ],
    });

    const filePath = req.file ? `/uploads/${req.file.filename}` : null;
    const newMessage = {
      senderId: req.user.id,
      sender: "user",
      text: content || "",
      file: filePath || undefined,
      date: new Date(),
    };

    if (chat) {
      chat.messages.push(newMessage);
      chat.read = false;
      await chat.save();
      await notifyUsers([admin._id], req.user.id, "message", "New message", content || "File attachment");
      return res.json({ message: "Message sent to admin", chat });
    }

    const newChat = new Message({
      fromUserId: req.user.id,
      fromUserEmail: senderEmail,
      to: admin._id,
      messages: [newMessage],
      read: false,
    });

    await newChat.save();
    await notifyUsers([admin._id], req.user.id, "message", "New message", content || "File attachment");
    res.json({ message: "Message sent to admin", chat: newChat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/admin-send", auth, admin, upload.single("file"), async (req, res) => {
  try {
    const senderUser = await User.findById(req.user.id);
    const senderEmail = req.user.email || senderUser?.email || "Admin";

    const { userId, text, message } = req.body;
    const content = text || message;
    if (!userId || (!content && !req.file)) {
      return res.status(400).json({ message: "User and message are required" });
    }

    const chat = await Message.findOne({
      $or: [
        { fromUserId: req.user.id, to: userId },
        { fromUserId: userId, to: req.user.id },
      ],
    });

    const filePath = req.file ? `/uploads/${req.file.filename}` : null;
    const newMessage = {
      senderId: req.user.id,
      sender: "admin",
      text: content || "",
      file: filePath || undefined,
      date: new Date(),
    };

    if (chat) {
      chat.messages.push(newMessage);
      chat.read = false;
      await chat.save();
      await notifyUsers([userId], req.user.id, "message", "New message", content || "File attachment");
      await recordAdminAction(req, "send_message", "user", userId);
      return res.json({ message: "Message sent to user", chat });
    }

    const newChat = new Message({
      fromUserId: req.user.id,
      fromUserEmail: senderEmail,
      to: userId,
      messages: [newMessage],
      read: false,
    });

    await newChat.save();
    await notifyUsers([userId], req.user.id, "message", "New message", content || "File attachment");
    await recordAdminAction(req, "send_message", "user", userId);
    res.json({ message: "Message sent to user", chat: newChat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// -------- EDIT MESSAGE --------
app.put("/edit-message/:chatId/:messageIndex", auth, async (req, res) => {
  try {
    const { chatId, messageIndex } = req.params;
    const { text } = req.body;

    if (!text || text.trim() === "") {
      return res.status(400).json({ message: "Message text is required" });
    }

    const chat = await Message.findById(chatId);
    if (!chat) {
      return res.status(404).json({ message: "Chat not found" });
    }

    const msgIndex = parseInt(messageIndex);
    if (msgIndex < 0 || msgIndex >= chat.messages.length) {
      return res.status(400).json({ message: "Invalid message index" });
    }

    const message = chat.messages[msgIndex];
    
    // Check if user is the sender
    if (message.senderId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Cannot edit message sent by others" });
    }

    // Check if message is deleted
    if (message.deleted) {
      return res.status(400).json({ message: "Cannot edit deleted message" });
    }

    message.text = text.trim();
    message.edited = true;
    message.editedAt = new Date();

    await chat.save();
    res.json({ message: "Message edited", chat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// -------- DELETE MESSAGE --------
app.delete("/delete-message/:chatId/:messageIndex", auth, async (req, res) => {
  try {
    const { chatId, messageIndex } = req.params;

    const chat = await Message.findById(chatId);
    if (!chat) {
      return res.status(404).json({ message: "Chat not found" });
    }

    const msgIndex = parseInt(messageIndex);
    if (msgIndex < 0 || msgIndex >= chat.messages.length) {
      return res.status(400).json({ message: "Invalid message index" });
    }

    const message = chat.messages[msgIndex];
    
    // Check if user is the sender
    if (message.senderId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Cannot delete message sent by others" });
    }

    // Mark as deleted instead of removing
    message.deleted = true;
    message.text = "[This message was deleted]";

    await chat.save();
    res.json({ message: "Message deleted", chat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// ---------------- Admin: update task text ----------------
app.put("/update-task/:userId/:taskId", auth, admin, async (req, res) => {
  try {
    const { userId, taskId } = req.params;
    const { task, dueDate, priority } = req.body;
    if (priority && !["low", "normal", "high"].includes(priority)) {
      return res.status(400).json({ message: "Invalid task priority" });
    }
    const parsedDueDate = dueDate === undefined ? undefined : parseDueDate(dueDate);
    if (dueDate !== undefined && parsedDueDate === undefined) {
      return res.status(400).json({ message: "Due date must use YYYY-MM-DD format" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const taskIndex = user.tasks.findIndex(t => t._id.toString() === taskId);
    if (taskIndex === -1) return res.status(404).json({ message: "Task not found" });

    if (task !== undefined) user.tasks[taskIndex].task = task;
    if (dueDate !== undefined) user.tasks[taskIndex].dueDate = parsedDueDate;
    if (priority !== undefined) user.tasks[taskIndex].priority = priority;
    await user.save();

    await notifyUsers([userId], req.user.id, "task", "Task updated", user.tasks[taskIndex].task || "");
    await recordAdminAction(req, "update_task", "task", taskId, user.tasks[taskIndex].task || "");
    res.json({ message: "Task Updated", task: user.tasks[taskIndex] });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Server Error" });
  }
});

// ---------------- User: update task status ----------------
app.put("/update-task/:taskId", auth, async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const taskIndex = user.tasks.findIndex(t => t._id.toString() === taskId);
    if (taskIndex === -1) return res.status(404).json({ message: "Task not found" });

    if (status) {
      if (!["pending", "waiting", "done"].includes(status.toLowerCase())) {
        return res.status(400).json({ message: "Invalid task status" });
      }
      user.tasks[taskIndex].status = status;
      user.tasks[taskIndex].notifyAdmin = true;
    }
    user.tasks[taskIndex].notifyUser = false;
    user.tasks[taskIndex].sender = "user";
    await user.save();
    if (status) {
      await notifyRole("admin", req.user.id, "task_update", "Task status updated", user.tasks[taskIndex].task || "");
    }

    res.json({ message: "Status Updated", task: user.tasks[taskIndex] });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Server Error" });
  }
});

app.post("/tasks/:taskId/notes", auth, async (req, res) => {
  try {
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text) return res.status(400).json({ message: "Progress note is required" });
    if (text.length > 1000) return res.status(400).json({ message: "Progress note is too long" });

    const user = await User.findOne({ "tasks._id": req.params.taskId });
    if (!user) return res.status(404).json({ message: "Task not found" });
    const task = user.tasks.id(req.params.taskId);
    if (req.user.role !== "admin" && user._id.toString() !== req.user.id) {
      return res.status(403).json({ message: "Access denied" });
    }

    const author = await User.findById(req.user.id).select("email");
    task.notes.push({ text, author: req.user.id, authorEmail: author?.email || req.user.email || "" });
    if (req.user.role === "admin") {
      task.notifyUser = true;
    } else {
      task.notifyAdmin = true;
    }
    await user.save();
    if (req.user.role === "admin") {
      await notifyUsers([user._id], req.user.id, "task_update", "Task progress note added", task.task || "");
    } else {
      await notifyRole("admin", req.user.id, "task_update", "Task progress note added", task.task || "");
    }
    res.status(201).json({ message: "Progress note added", notes: task.notes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.put("/clear-user-task-notifications", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.tasks.forEach((task) => {
      task.notifyUser = false;
    });

    await user.save();
    res.json({ message: "User notifications cleared" });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Server Error" });
  }
});

app.put("/clear-admin-task-notifications/:userId", auth, admin, async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.tasks.forEach((task) => {
      task.notifyAdmin = false;
    });

    await user.save();
    res.json({ message: "Admin notifications cleared" });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Server Error" });
  }
});

// -------- ADMIN (SELF) ARCHIVE TASK --------
app.put("/user/archive-my-task/:taskId", auth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  const task = user.tasks.id(req.params.taskId);
  if (!task) {
    if (req.user.role !== "admin") return res.status(404).json({ message: "Task not found" });
    const owner = await User.findOne({ "tasks._id": req.params.taskId });
    if (!owner) return res.status(404).json({ message: "Task not found" });
    owner.tasks.id(req.params.taskId).archived = true;
    await owner.save();
    return res.json({ message: "Task archived" });
  }

  task.archived = true;
  await user.save();

  res.json({ message: "User Task archived" });
});

// -------- RESTORE ARCHIVED TASK (ADMIN SELF) --------
app.put("/restore-my-task/:taskId", auth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  const task = user.tasks.id(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found" });

  task.archived = false;
  await user.save();

  res.json({ message: "Task restored" });
});

//-----------update task status---------------
app.put("/update-task-status/:taskId", auth, async (req, res) => {
  const { status } = req.body;

  const user = await User.findOne({ "tasks._id": req.params.taskId });
  if (!user) return res.status(404).json({ message: "Task not found" });
  if (req.user.role !== "admin" && user._id.toString() !== req.user.id) {
    return res.status(403).json({ message: "Access denied" });
  }
  const task = user.tasks.id(req.params.taskId);
  task.status = status;

  await user.save();
  res.json({ message: "Status updated" });
});

//------------------get tasks for logged in user----------
app.get("/my-tasks", auth, async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json(user.tasks);
});

const getTodayDateRange = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date();
  end.setHours(23, 59, 59, 999);

  return { start, end };
};

app.get("/my-attendance", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const { start, end } = getTodayDateRange();
    const todayRecord = user.attendance?.find((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    });

    if (todayRecord) return res.json(todayRecord);
    const approvedLeave = await LeaveRequest.exists({
      user: user._id,
      status: "approved",
      startDate: { $lte: end },
      endDate: { $gte: start }
    });
    res.json({ status: approvedLeave ? "Leave" : "A", loginTime: null, logoutTime: null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/attendance/checkin", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const { start, end } = getTodayDateRange();
    const todayRecordIndex = user.attendance?.findIndex((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    }) ?? -1;

    const loginTime = new Date();
    const attendanceEntry = {
      date: loginTime,
      status: "P",
      loginTime,
      logoutTime: null,
      updatedAt: loginTime,
    };

    if (todayRecordIndex >= 0) {
      user.attendance[todayRecordIndex].status = "P";
      user.attendance[todayRecordIndex].loginTime = user.attendance[todayRecordIndex].loginTime || loginTime;
      user.attendance[todayRecordIndex].logoutTime = null;
      user.attendance[todayRecordIndex].updatedAt = loginTime;
    } else {
      user.attendance.push(attendanceEntry);
    }

    await user.save();
    const saved = user.attendance.find((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    });

    res.json({ message: "Checked in successfully", attendance: saved || attendanceEntry });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/attendance/od", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const { start, end } = getTodayDateRange();
    const todayRecordIndex = user.attendance?.findIndex((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    }) ?? -1;

    const now = new Date();
    const entry = {
      date: now,
      status: "OD",
      loginTime: now,
      logoutTime: null,
      updatedAt: now,
    };

    if (todayRecordIndex >= 0) {
      user.attendance[todayRecordIndex].status = "OD";
      user.attendance[todayRecordIndex].loginTime = user.attendance[todayRecordIndex].loginTime || now;
      user.attendance[todayRecordIndex].logoutTime = null;
      user.attendance[todayRecordIndex].updatedAt = now;
    } else {
      user.attendance.push(entry);
    }

    await user.save();
    const saved = user.attendance.find((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    });

    res.json({ message: "OD marked successfully", attendance: saved || entry });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/attendance/checkout", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const { start, end } = getTodayDateRange();
    const todayRecordIndex = user.attendance?.findIndex((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    }) ?? -1;

    const logoutTime = new Date();

    if (todayRecordIndex >= 0) {
      user.attendance[todayRecordIndex].logoutTime = logoutTime;
      user.attendance[todayRecordIndex].status = user.attendance[todayRecordIndex].status === "OD" ? "OD" : "P";
      user.attendance[todayRecordIndex].updatedAt = logoutTime;
    } else {
      user.attendance.push({
        date: logoutTime,
        status: "P",
        loginTime: null,
        logoutTime,
        updatedAt: logoutTime,
      });
    }

    await user.save();
    const saved = user.attendance.find((item) => {
      const itemDate = new Date(item.date);
      return itemDate >= start && itemDate <= end;
    });

    res.json({ message: "Checked out successfully", attendance: saved || user.attendance[user.attendance.length - 1] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/admin/attendance", auth, admin, async (req, res) => {
  try {
    const users = await User.find({ role: "user" }, "email attendance role").sort({ email: 1 });
    const { start, end } = getTodayDateRange();
    const approvedLeaves = await LeaveRequest.find({
      status: "approved",
      startDate: { $lte: end },
      endDate: { $gte: start }
    }).select("user");
    const usersOnLeave = new Set(approvedLeaves.map((leave) => leave.user.toString()));

    const attendanceData = users.map((user) => {
      const todayRecord = user.attendance?.find((item) => {
        const itemDate = new Date(item.date);
        return itemDate >= start && itemDate <= end;
      });

      return {
        _id: user._id,
        email: user.email,
        role: user.role,
        status: todayRecord?.status || (usersOnLeave.has(user._id.toString()) ? "Leave" : "A"),
        loginTime: todayRecord?.loginTime || null,
        logoutTime: todayRecord?.logoutTime || null,
      };
    });

    res.json(attendanceData);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

//------------------Edit Task------------------------
app.put("/edit-task/:taskId", auth, async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Access denied" });
  const { task, dueDate, priority } = req.body;
  if (priority && !["low", "normal", "high"].includes(priority)) {
    return res.status(400).json({ message: "Invalid task priority" });
  }
  const parsedDueDate = dueDate === undefined ? undefined : parseDueDate(dueDate);
  if (dueDate !== undefined && parsedDueDate === undefined) {
    return res.status(400).json({ message: "Due date must use YYYY-MM-DD format" });
  }
  const user = await User.findOne({ "tasks._id": req.params.taskId });
  if (!user) return res.status(404).json({ message: "Task not found" });
  const taskEntry = user.tasks.id(req.params.taskId);
  if (task !== undefined) taskEntry.task = task;
  if (dueDate !== undefined) taskEntry.dueDate = parsedDueDate;
  if (priority !== undefined) taskEntry.priority = priority;
  await user.save();
  await notifyUsers([user._id], req.user.id, "task", "Task updated", taskEntry.task || "");
  await recordAdminAction(req, "update_task", "task", req.params.taskId, taskEntry.task || "");
  res.json({ message: "Task updated", task: taskEntry });
});

//-----------------------Archive user task-------------------
app.put("/admin/archive-my-task/:taskId", auth, async (req, res) => {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Access denied" });
  const result = await User.updateOne(
    { "tasks._id": req.params.taskId },
    { $set: { "tasks.$.archived": true } }
  );
  if (!result.matchedCount) return res.status(404).json({ message: "Task not found" });
  await recordAdminAction(req, "archive_task", "task", req.params.taskId);
  res.json({ message: "Archived" });
});

//-----------Mark as Read in Inbox/Messages----------------
app.put("/admin//messages/read/:id", authenticate, async (req, res) => {
  await Message.findByIdAndUpdate(req.params.id, { read: true });
  res.json({ message: "Marked as read" });
});

//-------------delete message------------
// DELETE entire chat (admin)
app.delete("/admin/messages/:id", authenticate, async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const { id } = req.params;

  const chat = await Message.findById(id);
  if (!chat) {
    return res.status(404).json({ message: "Chat not found" });
  }

  await Message.findByIdAndDelete(id);
  await recordAdminAction(req, "delete_chat", "message", id);

  res.json({ message: "Chat deleted" });
});

function getMonthParts(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(value || "");
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const month = match ? Number(match[2]) : now.getMonth() + 1;
  if (!Number.isInteger(year) || month < 1 || month > 12 || year < 2000 || year > 9999) {
    return null;
  }
  return { year, month };
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function attendanceMonth(user, year, month, leaves = []) {
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
  const today = new Date();
  const elapsedDays = monthStart > new Date(today.getFullYear(), today.getMonth(), today.getDate())
    ? 0
    : Math.min(monthEnd.getDate(), monthStart.getFullYear() === today.getFullYear() && monthStart.getMonth() === today.getMonth()
      ? today.getDate()
      : monthEnd.getDate());
  const records = new Map((user.attendance || [])
    .filter((entry) => {
      const date = new Date(entry.date);
      return date >= monthStart && date <= monthEnd;
    })
    .map((entry) => [localDateKey(new Date(entry.date)), entry]));
  const approvedLeaveDays = new Set();
  leaves.forEach((leave) => {
    const start = new Date(Math.max(new Date(leave.startDate).getTime(), monthStart.getTime()));
    const end = new Date(Math.min(new Date(leave.endDate).getTime(), monthEnd.getTime()));
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      approvedLeaveDays.add(localDateKey(cursor));
    }
  });

  const days = [];
  let present = 0;
  let od = 0;
  let absent = 0;
  for (let day = 1; day <= monthEnd.getDate(); day += 1) {
    const date = new Date(year, month - 1, day);
    const key = localDateKey(date);
    const record = records.get(key);
    const isElapsed = day <= elapsedDays;
    const status = record?.status === "P" || record?.status === "OD"
      ? record.status
      : approvedLeaveDays.has(key) ? "Leave" : record?.status || (isElapsed ? "A" : "-");
    if (status === "P") present += 1;
    if (status === "OD") od += 1;
    if (status === "A" && !approvedLeaveDays.has(key)) absent += 1;
    days.push({
      date: key,
      status,
      loginTime: record?.loginTime || null,
      logoutTime: record?.logoutTime || null
    });
  }

  return {
    days,
    summary: { present, od, absent, leave: approvedLeaveDays.size }
  };
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

app.get("/attendance/history", auth, async (req, res) => {
  try {
    const parts = getMonthParts(req.query.month);
    if (!parts) return res.status(400).json({ message: "Month must use YYYY-MM format" });
    const user = await User.findById(req.user.id).select("email attendance");
    if (!user) return res.status(404).json({ message: "User not found" });
    const monthStart = new Date(parts.year, parts.month - 1, 1);
    const monthEnd = new Date(parts.year, parts.month, 0, 23, 59, 59, 999);
    const leaves = await LeaveRequest.find({
      user: user._id,
      status: "approved",
      startDate: { $lte: monthEnd },
      endDate: { $gte: monthStart }
    }).select("startDate endDate");
    res.json({
      month: req.query.month || `${parts.year}-${String(parts.month).padStart(2, "0")}`,
      ...attendanceMonth(user, parts.year, parts.month, leaves)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/attendance/history/export", auth, async (req, res) => {
  try {
    const parts = getMonthParts(req.query.month);
    if (!parts) return res.status(400).json({ message: "Month must use YYYY-MM format" });
    const user = await User.findById(req.user.id).select("email attendance");
    if (!user) return res.status(404).json({ message: "User not found" });
    const monthStart = new Date(parts.year, parts.month - 1, 1);
    const monthEnd = new Date(parts.year, parts.month, 0, 23, 59, 59, 999);
    const leaves = await LeaveRequest.find({
      user: user._id,
      status: "approved",
      startDate: { $lte: monthEnd },
      endDate: { $gte: monthStart }
    }).select("startDate endDate");
    const report = attendanceMonth(user, parts.year, parts.month, leaves);
    const rows = [["Date", "Status", "Login", "Logout"], ...report.days.map((day) => [
      day.date,
      day.status,
      day.loginTime ? new Date(day.loginTime).toISOString() : "",
      day.logoutTime ? new Date(day.logoutTime).toISOString() : ""
    ])];
    res.type("text/csv").attachment(`attendance-${parts.year}-${String(parts.month).padStart(2, "0")}.csv`)
      .send(rows.map((row) => row.map(csvCell).join(",")).join("\r\n"));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/admin/attendance/history", auth, admin, async (req, res) => {
  try {
    const parts = getMonthParts(req.query.month);
    if (!parts) return res.status(400).json({ message: "Month must use YYYY-MM format" });
    const users = await User.find({ role: "user" }).select("email attendance").sort({ email: 1 });
    const monthStart = new Date(parts.year, parts.month - 1, 1);
    const monthEnd = new Date(parts.year, parts.month, 0, 23, 59, 59, 999);
    const reportUsers = await Promise.all(users.map(async (user) => {
      const leaves = await LeaveRequest.find({
        user: user._id,
        status: "approved",
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart }
      }).select("startDate endDate");
      return {
        _id: user._id,
        email: user.email,
        ...attendanceMonth(user, parts.year, parts.month, leaves)
      };
    }));
    res.json({
      month: req.query.month || `${parts.year}-${String(parts.month).padStart(2, "0")}`,
      users: reportUsers
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/admin/attendance/history/export", auth, admin, async (req, res) => {
  try {
    const parts = getMonthParts(req.query.month);
    if (!parts) return res.status(400).json({ message: "Month must use YYYY-MM format" });
    const users = await User.find({ role: "user" }).select("email attendance").sort({ email: 1 });
    const monthStart = new Date(parts.year, parts.month - 1, 1);
    const monthEnd = new Date(parts.year, parts.month, 0, 23, 59, 59, 999);
    const rows = [["Email", "Date", "Status", "Login", "Logout"]];
    for (const user of users) {
      const leaves = await LeaveRequest.find({
        user: user._id,
        status: "approved",
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart }
      }).select("startDate endDate");
      const report = attendanceMonth(user, parts.year, parts.month, leaves);
      report.days.forEach((day) => rows.push([
        user.email,
        day.date,
        day.status,
        day.loginTime ? new Date(day.loginTime).toISOString() : "",
        day.logoutTime ? new Date(day.logoutTime).toISOString() : ""
      ]));
    }
    res.type("text/csv").attachment(`attendance-${parts.year}-${String(parts.month).padStart(2, "0")}.csv`)
      .send(rows.map((row) => row.map(csvCell).join(",")).join("\r\n"));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/admin/dashboard-summary", auth, admin, async (req, res) => {
  try {
    const users = await User.find({ role: "user" }).select("attendance tasks");
    const { start, end } = getTodayDateRange();
    const approvedLeaves = await LeaveRequest.find({
      status: "approved",
      startDate: { $lte: end },
      endDate: { $gte: start }
    }).select("user");
    const usersOnLeave = new Set(approvedLeaves.map((leave) => leave.user.toString()));
    const summary = { present: 0, od: 0, absent: 0, leave: 0, tasks: { pending: 0, waiting: 0, done: 0, other: 0 } };
    users.forEach((user) => {
      const today = user.attendance?.find((entry) => {
        const date = new Date(entry.date);
        return date >= start && date <= end;
      });
      if (today?.status === "P") summary.present += 1;
      else if (today?.status === "OD") summary.od += 1;
      else if (usersOnLeave.has(user._id.toString())) summary.leave += 1;
      else summary.absent += 1;
      (user.tasks || []).filter((task) => !task.archived).forEach((task) => {
        const status = String(task.status || "").toLowerCase();
        if (Object.prototype.hasOwnProperty.call(summary.tasks, status)) summary.tasks[status] += 1;
        else summary.tasks.other += 1;
      });
    });
    res.json({
      attendance: { present: summary.present, od: summary.od, absent: summary.absent, leave: summary.leave },
      tasks: summary.tasks,
      userCount: users.length
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/leave-requests", auth, async (req, res) => {
  try {
    const { startDate, endDate, reason } = req.body;
    if (typeof startDate !== "string" || typeof endDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return res.status(400).json({ message: "Valid start and end dates are required" });
    }
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T23:59:59.999`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end ||
      localDateKey(start) !== startDate || localDateKey(end) !== endDate) {
      return res.status(400).json({ message: "Leave date range is invalid" });
    }
    if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 1000) {
      return res.status(400).json({ message: "Reason is required (maximum 1000 characters)" });
    }
    const overlap = await LeaveRequest.findOne({
      user: req.user.id,
      status: { $in: ["pending", "approved"] },
      startDate: { $lte: end },
      endDate: { $gte: start }
    });
    if (overlap) return res.status(409).json({ message: "You already have a pending or approved leave request for these dates" });

    const leave = await LeaveRequest.create({
      user: req.user.id,
      startDate: start,
      endDate: end,
      reason: reason.trim()
    });
    await notifyRole("admin", req.user.id, "leave", "Leave request submitted", reason.trim());
    res.status(201).json(leave);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/leave-requests", auth, async (req, res) => {
  try {
    const query = req.user.role === "admin" ? {} : { user: req.user.id };
    const leaves = await LeaveRequest.find(query)
      .populate("user", "email")
      .populate("reviewedBy", "email")
      .sort({ createdAt: -1 });
    res.json(leaves);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.put("/leave-requests/:id/review", auth, admin, async (req, res) => {
  try {
    const { status, reviewNote = "" } = req.body;
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ message: "Status must be approved or rejected" });
    }
    if (typeof reviewNote !== "string" || reviewNote.length > 1000) {
      return res.status(400).json({ message: "Review note must be 1000 characters or fewer" });
    }
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ message: "Leave request not found" });
    if (leave.status !== "pending") return res.status(409).json({ message: "Leave request has already been reviewed" });
    leave.status = status;
    leave.reviewedBy = req.user.id;
    leave.reviewedAt = new Date();
    leave.reviewNote = reviewNote.trim();
    await leave.save();
    await notifyUsers([leave.user], req.user.id, "leave", `Leave request ${status}`, leave.reviewNote || `Your request from ${localDateKey(leave.startDate)} to ${localDateKey(leave.endDate)} was ${status}.`);
    await recordAdminAction(req, `${status}_leave_request`, "leave_request", leave._id, leave.reviewNote);
    res.json(leave);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/notifications", auth, async (req, res) => {
  try {
    const notifications = await Notification.find({ recipient: req.user.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json(notifications);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.put("/notifications/:id/read", auth, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user.id },
      { $set: { readAt: new Date() } },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: "Notification not found" });
    res.json(notification);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.put("/notifications/read-all", auth, async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { recipient: req.user.id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    res.json({ message: "Notifications marked as read", modifiedCount: result.modifiedCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/admin/audit-log", auth, admin, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit).lean();
    res.json(logs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

