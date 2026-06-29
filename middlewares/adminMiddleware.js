import jwt from "jsonwebtoken";
import User from "../models/User.js";

const ADMIN_ROLES = ["admin", "content_editor", "support"];

// Base gate: validates token + allows any admin-type role
export const isAdmin = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }
    if (!token) return res.status(401).json({ success: false, message: "Access token required" });

    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const user = await User.findByPk(decoded.id);

    if (!user) return res.status(401).json({ success: false, message: "User not found" });
    if (!ADMIN_ROLES.includes(user.role)) {
      return res.status(403).json({ success: false, message: "Admin access required" });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
};

// Master only (role === "admin")
export const requireMaster = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ success: false, message: "Master admin access required" });
  }
  next();
};

// Support or master (user data — users, subs, payments)
export const requireSupport = (req, res, next) => {
  if (!["admin", "support"].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: "Support access required" });
  }
  next();
};

// Content editor or master (study data — questions, roadmap)
export const requireContent = (req, res, next) => {
  if (!["admin", "content_editor"].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: "Content editor access required" });
  }
  next();
};
