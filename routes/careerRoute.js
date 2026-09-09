import express from "express";
import multer from "multer";
import CareerRole from "../models/CareerRole.js";
import { applyToCareerRole } from "../controllers/careerApplicationController.js";

const router = express.Router();

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const MAX_RESUME_BYTES = 500 * 1024; // 500KB — enforced server-side regardless of what the client checked

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error("Resume must be a PDF or Word document"));
    }
    cb(null, true);
  },
});

// Wraps multer so its errors come back as clean JSON instead of the default
// Express error page.
function handleResumeUpload(req, res, next) {
  upload.single("resume")(req, res, (err) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ success: false, message: "Resume must be under 500KB" });
    }
    if (err) {
      return res.status(400).json({ success: false, message: err.message || "Upload failed" });
    }
    next();
  });
}

// Public — powers the /career page. Only active roles, oldest-added first.
router.get("/", async (req, res) => {
  try {
    const roles = await CareerRole.findAll({
      where: { active: true },
      order: [["createdAt", "ASC"]],
      attributes: ["id", "title", "type", "experience", "location", "description"],
    });
    res.set("Cache-Control", "public, max-age=300");
    return res.json({ success: true, data: roles });
  } catch (err) {
    console.error("List career roles error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

router.post("/:roleId/apply", handleResumeUpload, applyToCareerRole);

export default router;
