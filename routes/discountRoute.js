import express from "express";
import { protect } from "../middlewares/authMiddleware.js";
import { authRateLimiter } from "../middlewares/authRateLimiter.js";
import { validateCoupon, getActiveCampaign } from "../controllers/discountPublicController.js";

const router = express.Router();

router.post("/coupons/validate", protect, authRateLimiter, validateCoupon);
router.get("/campaigns/active", getActiveCampaign);

export default router;
