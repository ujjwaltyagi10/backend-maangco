import express from "express";
import CareerRole from "../models/CareerRole.js";

const router = express.Router();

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

export default router;
