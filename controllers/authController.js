import bcrypt from "bcryptjs";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import Subscription from "../models/Subscription.js";
import sendMail from "../utils/sendMail.js";
import {
  generateAccessToken,
  generateRefreshToken,
} from "../utils/generateTokens.js";

import hashToken from "../utils/hashToken.js";
import jwt from "jsonwebtoken";
import { trackEvent, identifyUser } from "../utils/mixpanel.js";

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const isProduction = process.env.NODE_ENV === "production";

const refreshCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: "/",
};


export const signup = async (req, res) => {
  try {
    const { first_name, last_name, email, password } = req.body;

    // ==========================
    // Required Fields Validation
    // ==========================
    if (!first_name || !last_name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    // ==========================
    // Email Validation
    // ==========================
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }

    // ==========================
    // Password Validation
    // ==========================
    const passwordRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/;

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        success: false,
        message:
          "Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number and one special character",
      });
    }

    // ==========================
    // Normalize Email
    // ==========================
    const normalizedEmail = email.toLowerCase().trim();

    // ==========================
    // Existing User Check
    // ==========================
    const existingUser = await User.findOne({
      where: {
        email: normalizedEmail,
      },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    // ==========================
    // Hash Password
    // ==========================
    const hashedPassword = await bcrypt.hash(password, 12);

    // ==========================
    // Verification Token
    // ==========================
    // const verificationToken = crypto.randomBytes(32).toString("hex");

    // const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // Raw token sent to email
    const verificationToken = crypto.randomBytes(32).toString("hex");

    // Hashed token stored in DB
    const hashedVerificationToken = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    const verificationExpiry = new Date(Date.now() + 30 * 60 * 1000);

    // ==========================
    // Create User
    // ==========================
    const user = await User.create({
      first_name: first_name.trim(),
      last_name: last_name.trim(),
      email: normalizedEmail,
      password: hashedPassword,

      provider: "email",

      // email_verification_token: verificationToken,
      email_verification_token: hashedVerificationToken,

      email_verification_expires: verificationExpiry,
    });

    trackEvent("Sign Up Completed", user.id, { method: "email", email: user.email });
    identifyUser(user.id, { $email: user.email, $first_name: user.first_name, $last_name: user.last_name, signup_method: "email" });

    // ==========================
    // Verification Link
    // ==========================
    const verificationLink = `${process.env.CLIENT_URL}/verify-email/${verificationToken}`;

    // ==========================
    // Send Verification Email
    // ==========================
    await sendMail({
      to: user.email,

      subject: "Verify Your Email - LCAuth",

      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin:auto;">
          <h2>Welcome to LCAuth 🎉</h2>

          <p>Hello ${user.first_name},</p>

          <p>
            Thank you for registering with LCAuth.
            Please verify your email address by clicking the button below.
          </p>

          <div style="margin:30px 0;">
            <a
              href="${verificationLink}"
              style="
                background:#2563eb;
                color:white;
                padding:12px 24px;
                text-decoration:none;
                border-radius:6px;
                display:inline-block;
              "
            >
              Verify Email
            </a>
          </div>

          <p>
            This verification link will expire in 30 minutes.
          </p>

          <p>
            If you didn't create this account,
            you can safely ignore this email.
          </p>

          <br>

          <p>
            Regards,<br>
            LCAuth Team
          </p>
        </div>
      `,
    });

    // ==========================
    // Notify Admin
    // ==========================
    await sendMail({
      to: process.env.ADMIN_EMAIL,

      subject: "New User Registration - LCAuth",

      html: `
        <div style="font-family: Arial, sans-serif;">
          <h2>New User Registered</h2>

          <p>
            A new user has signed up on LCAuth.
          </p>

          <hr>

          <p>
            <strong>Name:</strong>
            ${user.first_name} ${user.last_name}
          </p>

          <p>
            <strong>Email:</strong>
            ${user.email}
          </p>

          <p>
            <strong>Provider:</strong>
            ${user.provider}
          </p>

          <p>
            <strong>User ID:</strong>
            ${user.id}
          </p>

          <p>
            <strong>Registered At:</strong>
            ${new Date().toLocaleString()}
          </p>
        </div>
      `,
    });

    // ==========================
    // Success Response
    // ==========================
    return res.status(201).json({
      success: true,
      message: "Account created successfully. Please verify your email.",
      data: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Signup Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while creating the account",
    });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Verification token is required",
      });
    }

    // const user = await User.findOne({
    //   where: {
    //     email_verification_token: token,
    //   },
    // });

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      where: {
        email_verification_token: hashedToken,
      },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid verification link",
      });
    }

    if (
      !user.email_verification_expires ||
      user.email_verification_expires < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Verification link expired",
      });
    }

    if (user.is_email_verified) {
      return res.status(400).json({
        success: false,
        message: "Email already verified",
      });
    }

    await user.update({
      is_email_verified: true,

      email_verification_token: null,

      email_verification_expires: null,
    });

    // ==========================
    // Success Email To User
    // ==========================

    await sendMail({
      to: user.email,

      subject: "Email Verified Successfully",

      html: `
      <div style="font-family:Arial">

        <h2>Email Verified Successfully 🎉</h2>

        <p>Hello ${user.first_name},</p>

        <p>
          Your email address has been verified successfully.
        </p>

        <p>
          You can now login to your account.
        </p>

        <a
          href="${process.env.CLIENT_URL}/login"
          style="
            background:#2563eb;
            color:white;
            padding:12px 20px;
            border-radius:6px;
            text-decoration:none;
            display:inline-block;
          "
        >
          Login Now
        </a>

      </div>
      `,
    });

    // ==========================
    // Notify Admin
    // ==========================

    await sendMail({
      to: process.env.ADMIN_EMAIL,

      subject: "User Email Verified",

      html: `
      <div style="font-family:Arial">

        <h2>User Verified Email</h2>

        <p>
          A user has successfully verified their email.
        </p>

        <hr>

        <p>
          <strong>Name:</strong>
          ${user.first_name} ${user.last_name}
        </p>

        <p>
          <strong>Email:</strong>
          ${user.email}
        </p>

        <p>
          <strong>User ID:</strong>
          ${user.id}
        </p>

        <p>
          <strong>Verified At:</strong>
          ${new Date().toLocaleString()}
        </p>

      </div>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    console.error("Verify Email Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const resendVerificationEmail = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const user = await User.findOne({
      where: {
        email: email.toLowerCase().trim(),
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.is_email_verified) {
      return res.status(400).json({
        success: false,
        message: "Email already verified",
      });
    }

    // const verificationToken = crypto.randomBytes(32).toString("hex");
    const verificationToken = crypto.randomBytes(32).toString("hex");

    const hashedVerificationToken = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    const verificationExpiry = new Date(Date.now() + 30 * 60 * 1000);

    await user.update({
      email_verification_token: hashedVerificationToken,

      email_verification_expires: verificationExpiry,
    });

    const verificationLink = `${process.env.CLIENT_URL}/verify-email/${verificationToken}`;

    await sendMail({
      to: user.email,

      subject: "Resend Email Verification",

      html: `
      <div style="font-family:Arial">

        <h2>Email Verification</h2>

        <p>Hello ${user.first_name},</p>

        <p>
          Here is your new verification link.
        </p>

        <a
          href="${verificationLink}"
          style="
            background:#2563eb;
            color:white;
            padding:12px 20px;
            border-radius:6px;
            text-decoration:none;
            display:inline-block;
          "
        >
          Verify Email
        </a>

        <p>
          This link expires in 30 minutes.
        </p>

      </div>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "Verification email sent successfully",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // ==========================
    // Validation
    // ==========================
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    // ==========================
    // Find User
    // ==========================
    const user = await User.findOne({
      where: {
        email: email.toLowerCase().trim(),
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    

    // ==========================
    // Google Account Check
    // ==========================
    if (user.provider === "google") {
      // User never created password
      if (!user.password) {
        return res.status(400).json({
          success: false,
          message: "Please continue with Google",
        });
      }

      // If password exists
      // continue normal password login
    }

    // ==========================
    // Email Verification Check
    // ==========================
    if (!user.is_email_verified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before login",
      });
    }

    // ==========================
    // Compare Password
    // ==========================
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // ==========================
    // Generate Tokens
    // ==========================
    const accessToken = generateAccessToken(user);

    const refreshToken = generateRefreshToken(user);

    // ==========================
    // Hash Refresh Token
    // ==========================
    const hashedRefreshToken = hashToken(refreshToken);

    // ==========================
    // Save Refresh Token
    // ==========================
    await user.update({
      refresh_token_hash: hashedRefreshToken,
      refresh_token_expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      last_login_at: new Date(),
    });

    // ==========================
    // Set Cookie
    // ==========================
    res.cookie("refreshToken", refreshToken, refreshCookieOptions);

    // ==========================
    // Success Response
    // ==========================
    return res.status(200).json({
      success: true,
      message: "Login successful",

      accessToken,

      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const googleAuthCallback = async (req, res) => {
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

  const buildRedirectUrl = ({
    success,
    message,
    accessToken = null,
    user = null,
  }) => {
    const redirectUrl = new URL("/auth/google/callback", clientUrl);
    redirectUrl.searchParams.set("success", success ? "true" : "false");
    redirectUrl.searchParams.set("message", message);

    if (accessToken) {
      redirectUrl.searchParams.set("accessToken", accessToken);
    }

    if (user) {
      redirectUrl.searchParams.set("user", JSON.stringify(user));
    }

    return redirectUrl.toString();
  };

  try {
    if (!req.user) {
      return res.redirect(
        buildRedirectUrl({
          success: false,
          message: "Google authentication failed",
        }),
      );
    }

    const user = req.user;

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    const hashedRefreshToken = hashToken(refreshToken);

    await user.update({
      // provider: "google",
      is_email_verified: true,
      refresh_token_hash: hashedRefreshToken,
      refresh_token_expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      last_login_at: new Date(),
    });

    res.cookie("refreshToken", refreshToken, refreshCookieOptions);

    return res.redirect(
      buildRedirectUrl({
        success: true,
        message: "Google authentication successful",
        accessToken,
        user: {
          id: user.id,
          first_name: user.first_name,
          last_name: user.last_name,
          email: user.email,
          role: user.role,
          provider: user.provider,
        },
      }),
    );
  } catch (error) {
    console.error("Google OAuth callback error:", error);

    return res.redirect(
      buildRedirectUrl({
        success: false,
        message: "Something went wrong during Google authentication",
      }),
    );
  }
};

export const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(200).json({
        success: true,
        message: "Logged out successfully",
      });
    }

    const hashedRefreshToken = hashToken(refreshToken);

    const user = await User.findOne({
      where: {
        refresh_token_hash: hashedRefreshToken,
      },
    });

    if (user) {
      await user.update({
        refresh_token_hash: null,
        refresh_token_expires: null,
      });
    }

    res.clearCookie("refreshToken", {
      path: "/",
      sameSite: refreshCookieOptions.sameSite,
      secure: refreshCookieOptions.secure,
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Logout Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({
      where: {
        email: email.toLowerCase().trim(),
      },
    });

    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If an account exists, password reset instructions have been sent",
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");

    const hashedResetToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    await user.update({
      password_reset_token: hashedResetToken,
      password_reset_expires: new Date(Date.now() + 30 * 60 * 1000),
    });

    const resetLink = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

    await sendMail({
      to: user.email,
      subject: "Reset Password",
      html: `
        <h2>Reset Password</h2>
        <a href="${resetLink}">
          Reset Password
        </a>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "Password reset email sent",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;

    const { password } = req.body;

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      where: {
        password_reset_token: hashedToken,
      },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid reset link",
      });
    }

    if (
      !user.password_reset_expires ||
      user.password_reset_expires < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Reset link expired",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await user.update({
      password: hashedPassword,

      password_reset_token: null,

      password_reset_expires: null,

      refresh_token_hash: null,

      refresh_token_expires: null,
    });

    return res.status(200).json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

// export const changePassword = async (req, res) => {
//   try {
//     const { currentPassword, newPassword } = req.body;

//     const user = await User.findByPk(req.user.id);

//     const isMatch = await bcrypt.compare(currentPassword, user.password);

//     if (!isMatch) {
//       return res.status(400).json({
//         success: false,
//         message: "Current password incorrect",
//       });
//     }

//     const hashedPassword = await bcrypt.hash(newPassword, 12);

//     await user.update({
//       password: hashedPassword,
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Password changed successfully",
//     });
//   } catch (error) {
//     console.error(error);

//     return res.status(500).json({
//       success: false,
//       message: "Something went wrong",
//     });
//   }
// };

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // ==========================
    // Basic Validation
    // ==========================
    if (!newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password is required",
      });
    }

    // ==========================
    // Password Strength
    // ==========================
    const passwordRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters with uppercase, lowercase, number and special character",
      });
    }

    // ==========================
    // Fetch Fresh User From DB
    // ==========================
    // req.user may not have the password field — always fetch from DB
    const user = await User.findByPk(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ==========================
    // Change vs Set-Up Flow
    // ==========================
    if (user.password) {
      // User already has a password — require currentPassword
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          message: "Current password is required",
        });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({
          success: false,
          message: "Current password is incorrect",
        });
      }
    }
    // else: Google user setting a password for the first time — skip current password check

    // ==========================
    // Hash & Save
    // ==========================
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await user.update({ password: hashedPassword });

    return res.status(200).json({
      success: true,
      message: user.password
        ? "Password changed successfully"
        : "Password set up successfully",
    });
  } catch (error) {
    console.error("Change Password Error:", error);
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

// export const getMe = async (req, res) => {
//   try {

    
//     const user = req.user;

//     return res.status(200).json({
//       success: true,
//       user: {
//         id: user.id,
//         first_name: user.first_name,
//         last_name: user.last_name,
//         email: user.email,
//         role: user.role,
//         provider: user.provider,
//         is_email_verified: user.is_email_verified,
//         last_login_at: user.last_login_at,
//         createdAt: user.createdAt,
//         has_password: !!user.password, // ✅ boolean, never expose the hash
//       },
//     });
//   } catch (error) {
//     console.error("Get Me Error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Something went wrong",
//     });
//   }
// };



export const getMe = async (req, res) => {
  try {
    const [user, activeSub] = await Promise.all([
      User.findByPk(req.user.id, {
        attributes: [
          "id",
          "first_name",
          "last_name",
          "email",
          "role",
          "provider",
          "is_email_verified",
          "last_login_at",
          "createdAt",
          "password",
        ],
      }),
      Subscription.findOne({
        where: { userId: req.user.id, status: "active" },
        order: [["createdAt", "DESC"]],
      }),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    let subscriptionData = null;

    if (activeSub) {
      const sub = activeSub;

      const isActive =
        !sub.currentEnd || new Date(sub.currentEnd) > new Date();

      subscriptionData = {
        plan: sub.plan,
        billing: sub.billing,
        status: sub.status,
        isActive,
        expiresAt: sub.currentEnd,
      };
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
        provider: user.provider,
        is_email_verified: user.is_email_verified,
        last_login_at: user.last_login_at,
        createdAt: user.createdAt,
        has_password: !!user.password,
      },
      subscription: subscriptionData,
    });
  } catch (error) {
    console.error("Get Me Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};



export const refreshAccessToken = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: "Refresh token missing",
      });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    const hashedRefreshToken = hashToken(refreshToken);

    const user = await User.findOne({
      where: {
        id: decoded.id,
        refresh_token_hash: hashedRefreshToken,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    }

    const accessToken = generateAccessToken(user);

    // Rotate refresh token so the 7-day window slides on each use
    const newRefreshToken = generateRefreshToken(user);
    const hashedNewRefreshToken = hashToken(newRefreshToken);

    await user.update({
      refresh_token_hash: hashedNewRefreshToken,
      refresh_token_expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    res.cookie("refreshToken", newRefreshToken, refreshCookieOptions);

    return res.status(200).json({
      success: true,
      accessToken,
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Refresh token expired",
    });
  }
};

export const googleOneTap = async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ success: false, message: "Missing credential" });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const { email, given_name, family_name, sub: googleId } = payload;

    let user = await User.findOne({ where: { email } });

    if (user) {
      if (!user.google_id) {
        await user.update({ google_id: googleId });
      }
    } else {
      user = await User.create({
        first_name: given_name,
        last_name: family_name || "",
        email,
        google_id: googleId,
        provider: "google",
        is_email_verified: true,
      });

      trackEvent("Sign Up Completed", user.id, { method: "google", email: user.email });
      identifyUser(user.id, { $email: user.email, $first_name: user.first_name, $last_name: user.last_name, signup_method: "google" });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    const hashedRefreshToken = hashToken(refreshToken);

    await user.update({
      is_email_verified: true,
      refresh_token_hash: hashedRefreshToken,
      refresh_token_expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      last_login_at: new Date(),
    });

    res.cookie("refreshToken", refreshToken, refreshCookieOptions);

    return res.status(200).json({
      success: true,
      accessToken,
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
        provider: user.provider,
      },
    });
  } catch (error) {
    console.error("Google One Tap error:", error);
    return res.status(401).json({ success: false, message: "Invalid Google credential" });
  }
};

// ─── OTP Auth ────────────────────────────────────────────────────────────────

export const sendOtp = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    // Rate-limit: max one OTP every 60 seconds
    let user = await User.findOne({ where: { email } });
    if (user && user.otp_last_sent_at) {
      const secondsSinceLast = (Date.now() - new Date(user.otp_last_sent_at).getTime()) / 1000;
      if (secondsSinceLast < 60) {
        const wait = Math.ceil(60 - secondsSinceLast);
        return res.status(429).json({
          success: false,
          message: `Please wait ${wait}s before requesting another code`,
        });
      }
    }

    // Generate a 6-digit OTP
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    if (!user) {
      // First-time user — create account with email only
      const emailPrefix = email.split("@")[0].replace(/[^a-zA-Z0-9]/g, "") || "User";
      user = await User.create({
        email,
        first_name: emailPrefix,
        last_name: "",
        provider: "email",
        is_email_verified: false,
        otp_hash: otpHash,
        otp_expires: otpExpires,
        otp_attempts: 0,
        otp_last_sent_at: new Date(),
      });
    } else {
      await user.update({
        otp_hash: otpHash,
        otp_expires: otpExpires,
        otp_attempts: 0,
        otp_last_sent_at: new Date(),
      });
    }

    await sendMail({
      to: email,
      subject: "Your MAANGco login code",
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e5e5;border-top:3px solid #c87c4a">
          <div style="padding:36px 36px 28px">
            <h2 style="margin:0 0 10px;font-size:24px;font-weight:700;color:#111">Your login code</h2>
            <p style="margin:0 0 28px;color:#666;font-size:15px;line-height:1.6">Use this code to sign in to MAANGco. It expires in <strong style="color:#111">10 minutes</strong>.</p>
            <div style="background:#faf7f4;border:1px solid #e8ddd4;border-radius:12px;padding:28px 16px;text-align:center;margin-bottom:28px">
              <div style="letter-spacing:14px;font-size:40px;font-weight:800;color:#c87c4a">${otp}</div>
            </div>
            <p style="margin:0;color:#999;font-size:13px;line-height:1.6">If you didn't request this code, you can safely ignore this email. This code will expire automatically.</p>
          </div>
          <div style="padding:16px 36px;background:#f9f9f9;border-top:1px solid #eeeeee">
            <p style="margin:0;font-size:12px;color:#bbb;text-align:center">© 2025 MAANGco · Interview Prep Platform</p>
          </div>
        </div>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "OTP sent to your email",
    });
  } catch (error) {
    console.error("Send OTP error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ success: false, message: "Email and OTP are required" });
    }

    const user = await User.findOne({ where: { email } });

    if (!user || !user.otp_hash || !user.otp_expires) {
      return res.status(400).json({ success: false, message: "No OTP found. Request a new one." });
    }

    // Check expiry
    if (new Date() > new Date(user.otp_expires)) {
      await user.update({ otp_hash: null, otp_expires: null, otp_attempts: 0 });
      return res.status(400).json({ success: false, message: "OTP expired. Request a new one." });
    }

    // Check attempts (max 5)
    if (user.otp_attempts >= 5) {
      await user.update({ otp_hash: null, otp_expires: null, otp_attempts: 0 });
      return res.status(400).json({ success: false, message: "Too many attempts. Request a new OTP." });
    }

    // Verify hash
    const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
    if (otpHash !== user.otp_hash) {
      await user.increment("otp_attempts");
      const remaining = 5 - (user.otp_attempts + 1);
      return res.status(400).json({
        success: false,
        message: remaining > 0 ? `Incorrect code. ${remaining} attempt${remaining !== 1 ? "s" : ""} left.` : "Too many attempts. Request a new OTP.",
      });
    }

    // OTP valid — clear it and issue tokens
    const refreshToken = generateRefreshToken(user);
    const accessToken = generateAccessToken(user);
    const hashedRefresh = hashToken(refreshToken);

    await user.update({
      otp_hash: null,
      otp_expires: null,
      otp_attempts: 0,
      is_email_verified: true,
      refresh_token_hash: hashedRefresh,
      refresh_token_expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      last_login_at: new Date(),
    });

    res.cookie("refreshToken", refreshToken, refreshCookieOptions);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      accessToken,
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};
