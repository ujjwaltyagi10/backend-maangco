import express from "express";
import passport from "passport";
import { authRateLimiter } from "../middlewares/authRateLimiter.js";
import { protect } from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validate.js";
import {
  sendOtpSchema,
  verifyOtpSchema,
  changePasswordSchema,
} from "../validators/authValidators.js";

import {
  sendOtp,
  verifyOtp,
  logout,
  refreshAccessToken,
  changePassword,
  getMe,
  googleAuthCallback,
  googleOneTap,
} from "../controllers/authController.js";

const router = express.Router();

/*
|--------------------------------------------------------------------------
| OTP Auth Routes
|--------------------------------------------------------------------------
*/

router.post("/send-otp", authRateLimiter, validate(sendOtpSchema), sendOtp);

router.post("/verify-otp", authRateLimiter, validate(verifyOtpSchema), verifyOtp);

router.post("/refresh-token", refreshAccessToken);

/*
|--------------------------------------------------------------------------
| Protected Routes
|--------------------------------------------------------------------------
*/

router.post("/logout", logout);

router.post("/change-password", protect, validate(changePasswordSchema), changePassword);

router.get("/me", protect, getMe);

/*
|--------------------------------------------------------------------------
| Google OAuth
|--------------------------------------------------------------------------
*/

router.post("/google/one-tap", authRateLimiter, googleOneTap);

router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    prompt: "consent",
  }),
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: `${process.env.CLIENT_URL || "http://localhost:5173"}/auth/google/callback?success=false&message=Google%20authentication%20failed`,
  }),
  googleAuthCallback,
);

export default router;
