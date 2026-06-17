import express from "express";
import { getProgress, toggleProgress } from "../controllers/progressController.js";
import { protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getProgress);
router.post("/toggle", protect, toggleProgress);

export default router;
