import express from "express";
import { PLANS } from "../config/plans.js";

const router = express.Router();

router.get("/", (req, res) => {
  res.set("Cache-Control", "public, max-age=3600");
  res.json({ success: true, plans: PLANS });
});

export default router;
