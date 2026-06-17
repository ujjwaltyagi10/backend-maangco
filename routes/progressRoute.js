import express from "express";
import { getProgress, toggleProgress, batchProgress } from "../controllers/progressController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getProgress);
router.post("/toggle", protect, toggleProgress);
router.post("/batch", protect, batchProgress);

export default router;
