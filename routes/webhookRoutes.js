import express from "express";
import crypto from "crypto";
import Subscription from "../models/Subscription.js";
import User from "../models/User.js";
import sendMail from "../utils/sendMail.js";

const router = express.Router();

const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;
const APP_URL = process.env.APP_URL || "https://prep-doc-sigma.vercel.app";

// ── Fire-and-forget email helper ──────────────────────────────
async function notify(userId, subject, html) {
  try {
    const user = await User.findByPk(userId, {
      attributes: ["name", "email"],
    });
    if (user) {
      await sendMail({ to: user.email, subject, html });
    }
  } catch (err) {
    console.error(`[EMAIL] Failed to notify userId ${userId}:`, err.message);
  }
}

// ── Color tokens ──────────────────────────────────────────────
const COLORS = {
  green: { badgeBg: "#ecfdf5", badgeText: "#047857" },
  amber: { badgeBg: "#fffbeb", badgeText: "#92400e" },
  red: { badgeBg: "#fef2f2", badgeText: "#b91c1c" },
  gray: { badgeBg: "#f3f4f6", badgeText: "#374151" },
};

// ── Subscription plan labels ──────────────────────────────────
// function getPlanLabel(plan) {
//   return { artist: "Artist", artist_plus: "Artist +", label: "Label" }[plan] ?? plan;
// }

function getPlanLabel(plan) {
  return (
    {
      monthly: "Monthly",
      yearly: "Yearly",
    }[plan] ?? plan
  );
}

// ── Shared UI pieces ──────────────────────────────────────────
function infoTable(rows) {
  const cells = rows
    .map(
      ([label, value, valueColor]) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid #f5f5f5;font-size:14px;">
        <span style="color:#9ca3af;">${label}</span>
        <span style="font-weight:500;${valueColor ? `color:${valueColor};` : "color:#111;"}">${value}</span>
      </div>`,
    )
    .join("");
  return `<div style="background:#f9fafb;border-radius:10px;padding:4px 20px;margin-bottom:28px;">${cells}</div>`;
}

function primaryBtn(href, label, color = "#111111") {
  return `<a href="${href}" style="display:inline-block;padding:11px 24px;border-radius:8px;background:${color};color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;letter-spacing:-0.1px;">${label}</a>`;
}

function secondaryLink(href, label) {
  return `<a href="${href}" style="font-size:14px;color:#6b7280;text-decoration:none;margin-left:16px;">${label}</a>`;
}

// ── Master email template ─────────────────────────────────────
function wrap(accentColor, badgeLabel, headingText, bodyHtml) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${headingText}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

          <!-- Card -->
          <tr>
            <td style="background:#ffffff;border-radius:12px;border:1px solid #e5e7eb;overflow:hidden;">

              <!-- Header -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:28px 40px;border-bottom:1px solid #f0f0f0;">
                    <span style="font-size:18px;font-weight:600;letter-spacing:-0.3px;color:#111111;">LCAuth</span>
                  </td>
                </tr>
              </table>

              <!-- Body -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:36px 40px;">

                    <!-- Badge -->
                    <div style="display:inline-block;padding:5px 12px;border-radius:20px;font-size:12px;font-weight:500;margin-bottom:20px;background:${accentColor.badgeBg};color:${accentColor.badgeText};">
                      ${badgeLabel}
                    </div>

                    <!-- Heading -->
                    <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;letter-spacing:-0.3px;color:#111111;line-height:1.3;">
                      ${headingText}
                    </h1>

                    <!-- Dynamic content -->
                    ${bodyHtml}

                  </td>
                </tr>
              </table>

              <!-- Footer -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:20px 40px;border-top:1px solid #f0f0f0;background:#fafafa;border-radius:0 0 12px 12px;">
                    <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.6;">
                      You're receiving this because you have an active subscription with LCAuth.
                      <a href="${APP_URL}/settings/notifications" style="color:#6b7280;">Manage preferences</a>
                    </p>
                    <p style="margin:6px 0 0;font-size:12px;color:#d1d5db;">
                      LCAuth Inc. &middot; support@lcauth.com
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ── Webhook route ─────────────────────────────────────────────
router.post(
  "/razorpay",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const requestId = crypto.randomUUID();

    console.log("=========================================");
    console.log(`[WEBHOOK HIT] ID: ${requestId}`);
    console.log(`[WEBHOOK HIT] Time: ${new Date().toISOString()}`);
    console.log(`[WEBHOOK HIT] Headers:`, JSON.stringify(req.headers, null, 2));
    console.log("=========================================");

    try {
      const signature = req.headers["x-razorpay-signature"];
      console.log(`[SIGNATURE] Received: ${signature}`);

      /*
      =========================================
      VERIFY SIGNATURE
      =========================================
      */
      const expectedSignature = crypto
        .createHmac("sha256", WEBHOOK_SECRET)
        .update(req.body)
        .digest("hex");

      console.log(`[SIGNATURE] Expected: ${expectedSignature}`);
      console.log(`[SIGNATURE] Match: ${expectedSignature === signature}`);

      if (expectedSignature !== signature) {
        console.warn(`[SIGNATURE] ❌ INVALID SIGNATURE — rejecting webhook`);
        return res.status(400).json({ message: "Invalid signature" });
      }

      console.log(`[SIGNATURE] ✅ Valid`);

      /*
      =========================================
      PARSE BODY
      =========================================
      */
      const body = JSON.parse(req.body.toString());
      console.log(
        `[PAYLOAD] Raw Razorpay Body:`,
        JSON.stringify(body, null, 2),
      );

      const event = body.event;
      const payload = body.payload?.subscription?.entity;

      console.log(`[EVENT] Type: ${event}`);
      console.log(
        `[PAYLOAD] Subscription Entity:`,
        JSON.stringify(payload, null, 2),
      );

      if (!payload) {
        console.warn(`[PAYLOAD] ❌ No subscription entity found in payload`);
        return res.status(400).json({ message: "No payload" });
      }

      const razorpaySubscriptionId = payload.id;
      console.log(`[DB] Looking up subscription: ${razorpaySubscriptionId}`);

      // const subscription = await Subscription.findOne({
      //   where: { razorpaySubscriptionId },
      // });

      // if (!subscription) {
      //   console.warn(
      //     `[DB] ⚠️ Subscription NOT found in DB: ${razorpaySubscriptionId}`,
      //   );
      //   return res.json({ status: "ok" });
      // }

      const subscription = await Subscription.findOne({
        where: { razorpaySubscriptionId },
      });

      if (!subscription) {
        console.warn(
          `[DB] ⚠️ Subscription NOT found in DB: ${razorpaySubscriptionId}`,
        );

        // ✅ CREATE FALLBACK RECORD (IMPORTANT)
        const newSub = await Subscription.create({
          userId: payload.notes?.userId,
          razorpaySubscriptionId,
          plan: payload.notes?.plan,
          billing: payload.notes?.billing,
          status: payload.status || "active",
        });

        console.log(`[DB] ✅ Created missing subscription from webhook`);

        // 👉 IMPORTANT: continue processing using this new record
        subscription = newSub;
      }

      console.log(
        `[DB] ✅ Subscription found:`,
        JSON.stringify(subscription.toJSON(), null, 2),
      );

      const now = new Date();
      const beforeUpdate = { ...subscription.toJSON() };

      /*
      =========================================
      EVENT HANDLING
      =========================================
      */
      console.log(`[EVENT] Handling: ${event}`);

      switch (event) {
        // case "subscription.activated":
        // case "subscription.charged": {
        //   subscription.status = "active";
        //   subscription.currentStart = payload.current_start
        //     ? new Date(payload.current_start * 1000)
        //     : subscription.currentStart;
        //   subscription.currentEnd = payload.current_end
        //     ? new Date(payload.current_end * 1000)
        //     : subscription.currentEnd;
        //   subscription.chargeAt = payload.charge_at
        //     ? new Date(payload.charge_at * 1000)
        //     : subscription.chargeAt;
        //   subscription.lastPaymentAttempt = now;

        //   if (subscription.currentEnd) {
        //     const grace = new Date(subscription.currentEnd);
        //     grace.setDate(grace.getDate() + 3);
        //     subscription.graceUntil = grace;
        //     console.log(
        //       `[GRACE] Grace period set until: ${grace.toISOString()}`,
        //     );
        //   }

        //   subscription.statusReason = "active_payment";

        //   const nextRenewal = subscription.currentEnd
        //     ? new Date(subscription.currentEnd).toDateString()
        //     : "N/A";

        //   await notify(
        //     subscription.userId,
        //     "Your LCAuth subscription has been renewed",
        //     wrap(
        //       COLORS.green,
        //       "Payment successful",
        //       "Your subscription has been renewed",
        //       `<p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
        //         Your <strong style="color:#111;">${planLabel}</strong> plan was successfully charged
        //         and your access has been extended.
        //       </p>
        //       ${infoTable([
        //         ["Plan", planLabel],
        //         ["Next renewal", nextRenewal, "#047857"],
        //         ["Status", "Active", "#047857"],
        //       ])}
        //       ${primaryBtn(`${APP_URL}/settings`, "View billing details")}`,
        //     ),
        //   );
        //   break;
        // }

        case "subscription.activated": {
          subscription.status = "active";
          subscription.currentStart = payload.current_start
            ? new Date(payload.current_start * 1000)
            : subscription.currentStart;
          subscription.currentEnd = payload.current_end
            ? new Date(payload.current_end * 1000)
            : subscription.currentEnd;
          subscription.chargeAt = payload.charge_at
            ? new Date(payload.charge_at * 1000)
            : subscription.chargeAt;
          subscription.lastPaymentAttempt = now;

          if (subscription.currentEnd) {
            const grace = new Date(subscription.currentEnd);
            grace.setDate(grace.getDate() + 3);
            subscription.graceUntil = grace;
            console.log(
              `[GRACE] Grace period set until: ${grace.toISOString()}`,
            );
          }

          subscription.statusReason = "active_payment";

          // ✅ ADD THIS BLOCK ↓
  // If this activation is a reactivation, cancel the old halted row.
  // A normal new signup won't have any halted row, so this is a no-op for them.
  const cancelledCount = await Subscription.update(
    { status: "cancelled", statusReason: "replaced_by_reactivation" },
    {
      where: {
        userId: subscription.userId,
        status: "halted",
      },
    }
  );
  console.log(`[REACTIVATE] Halted subs cancelled: ${cancelledCount[0]}`);
  // ✅ ADD THIS BLOCK ↑

          const nextRenewal = subscription.currentEnd
            ? new Date(subscription.currentEnd).toDateString()
            : "N/A";

          await notify(
            subscription.userId,
            "Welcome to LCAuth — your subscription is now active",
            wrap(
              COLORS.green,
              "Subscription activated",
              "Welcome! Your subscription is now active",
              `<p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
        Your <strong style="color:#111;">${getPlanLabel(subscription.plan)}</strong> plan is now active.
        You're all set to get started.
      </p>
      ${infoTable([
        ["Plan", getPlanLabel(subscription.plan)],
        ["Billing starts", nextRenewal, "#047857"],
        ["Status", "Active", "#047857"],
      ])}
      ${primaryBtn(`${APP_URL}/dashboard`, "Go to dashboard")}`,
            ),
          );
          break;
        }

        case "subscription.charged": {
          subscription.status = "active";
          subscription.currentStart = payload.current_start
            ? new Date(payload.current_start * 1000)
            : subscription.currentStart;
          subscription.currentEnd = payload.current_end
            ? new Date(payload.current_end * 1000)
            : subscription.currentEnd;
          subscription.chargeAt = payload.charge_at
            ? new Date(payload.charge_at * 1000)
            : subscription.chargeAt;
          subscription.lastPaymentAttempt = now;

          if (subscription.currentEnd) {
            const grace = new Date(subscription.currentEnd);
            grace.setDate(grace.getDate() + 3);
            subscription.graceUntil = grace;
            console.log(
              `[GRACE] Grace period set until: ${grace.toISOString()}`,
            );
          }

          subscription.statusReason = "active_payment";

          const nextRenewal = subscription.currentEnd
            ? new Date(subscription.currentEnd).toDateString()
            : "N/A";

          await notify(
            subscription.userId,
            "Your LCAuth subscription has been renewed",
            wrap(
              COLORS.green,
              "Payment successful",
              "Your subscription has been renewed",
              `<p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
        Your <strong style="color:#111;">${getPlanLabel(subscription.plan)}</strong> plan was successfully charged
        and your access has been extended.
      </p>
      ${infoTable([
        ["Plan", getPlanLabel(subscription.plan)],
        ["Next renewal", nextRenewal, "#047857"],
        ["Status", "Active", "#047857"],
      ])}
      ${primaryBtn(`${APP_URL}/settings`, "View billing details")}`,
            ),
          );
          break;
        }

        case "subscription.pending":
          subscription.status = "pending";
          subscription.lastPaymentAttempt = now;
          subscription.statusReason = "payment_pending";

          await notify(
            subscription.userId,
            "Action may be needed — LCAuth payment retrying",
            wrap(
              COLORS.amber,
              "Payment pending",
              "We're retrying your payment",
              `<p style="margin:0 0 20px;font-size:15px;color:#6b7280;line-height:1.6;">
                Your recent payment attempt didn't go through. We'll automatically retry over the
                next few days — no action is needed right now.
              </p>
              <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:16px 20px;margin-bottom:28px;font-size:14px;color:#92400e;line-height:1.6;">
                If all retries fail, we'll send you a separate notification.
                Your access remains active in the meantime.
              </div>
              ${primaryBtn(`${APP_URL}/settings`, "Login Now")}`,
            ),
          );
          break;

        case "subscription.halted": {
          const grace = new Date();
          grace.setDate(grace.getDate() + 3);

          subscription.status = "halted";
          subscription.statusReason = "retry_failed";
          subscription.graceUntil = grace;
          subscription.lastPaymentAttempt = now;

          await notify(
            subscription.userId,
            "Action required — LCAuth payment failed",
            wrap(
              COLORS.red,
              "Action required",
              "Your payment could not be processed",
              `<div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid #f0f0f0;">
      <div style="width:32px;height:32px;border-radius:50%;background:#FEF2F2;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M8 2L14.5 13H1.5L8 2Z" stroke="#B91C1C" stroke-width="1.5" stroke-linejoin="round"/><line x1="8" y1="7" x2="8" y2="10" stroke="#B91C1C" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="11.5" r="0.75" fill="#B91C1C"/></svg>
      </div>
      <div>
        <p style="margin:0;font-size:14px;font-weight:600;color:#111;">Payment failed</p>
        <p style="margin:0;font-size:12px;color:#6b7280;">Action required to keep your account active</p>
      </div>
    </div>
    <p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
      We were unable to renew your <strong style="color:#111;">${getPlanLabel(subscription.plan)}</strong> plan
      after multiple attempts. To keep your account active, please update your payment details.
    </p>
    ${infoTable([
      ["Plan", getPlanLabel(subscription.plan)],
      ["Access until", grace.toDateString(), "#b91c1c"],
      ["Status", "Payment failed", "#b91c1c"],
    ])}
    ${primaryBtn(`${APP_URL}/settings`, "Fix payment", "#DC2626")}
    ${secondaryLink(`mailto:support@lcauth.com`, "Contact support")}`,
            ),
          );
          break;
        }

        case "subscription.cancelled":
          // ✅ Guard: never cancel a halted sub via webhook
          // Razorpay fires cancelled for old halted sub when new reactivation sub is dismissed
          if (subscription.status === "halted") {
            console.warn(
              `[WEBHOOK] Skipping cancel for halted sub ${razorpaySubscriptionId} — status protected`,
            );
            break;
          }
          subscription.status = "cancelled";
          subscription.cancelAt = now;
          subscription.statusReason = "user_cancelled";

          await notify(
            subscription.userId,
            "Your LCAuth subscription has been cancelled",
            wrap(
              COLORS.gray,
              "Subscription cancelled",
              "Your subscription has been cancelled",
              `<p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
                Your <strong style="color:#111;">${getPlanLabel(subscription.plan)}</strong> plan has been cancelled as requested.
                You can resubscribe at any time from your dashboard.
              </p>
              ${infoTable([
                ["Plan", getPlanLabel(subscription.plan)],
                ["Cancelled on", now.toDateString()],
              ])}
              <p style="font-size:14px;color:#9ca3af;margin:0 0 24px;line-height:1.6;">
                We'd love to know why you left — your feedback helps us improve.
              </p>
              ${primaryBtn(`${APP_URL}/subscribe`, "Resubscribe")}
              ${secondaryLink(`${APP_URL}/help`, "Share feedback")}`,
            ),
          );
          break;

        case "subscription.completed":
          subscription.status = "completed";
          subscription.statusReason = "cycle_completed";

          await notify(
            subscription.userId,
            "Your LCAuth subscription has ended",
            wrap(
              COLORS.gray,
              "Subscription ended",
              "Your subscription has ended",
              `<p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
                Your <strong style="color:#111;">${getPlanLabel(subscription.plan)}</strong> plan has completed all its billing cycles.
                Thank you for being a LCAuth customer.
              </p>
              ${infoTable([
                ["Plan", getPlanLabel(subscription.plan)],
                ["Ended on", now.toDateString()],
              ])}
              <p style="font-size:14px;color:#9ca3af;margin:0 0 24px;line-height:1.6;">
                You can renew at any time to continue enjoying LCAuth.
              </p>
              ${primaryBtn(`${APP_URL}/subscribe`, "Renew subscription")}`,
            ),
          );
          break;

        case "subscription.authenticated":
          subscription.status = "authenticated";
          subscription.statusReason = "mandate_verified";
          break;

        case "subscription.resumed": {
          subscription.status = "active";
          subscription.statusReason = "resumed";

          const resumedNextRenewal = subscription.currentEnd
            ? new Date(subscription.currentEnd).toDateString()
            : "N/A";

          await notify(
            subscription.userId,
            "Your LCAuth subscription is active again",
            wrap(
              COLORS.green,
              "Subscription active",
              "Welcome back — your subscription is active",
              `<p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
                Your <strong style="color:#111;">${getPlanLabel(subscription.plan)}</strong> plan has been successfully resumed.
                You're all set.
              </p>
              ${infoTable([
                ["Plan", getPlanLabel(subscription.plan)],
                ["Next renewal", resumedNextRenewal, "#047857"],
                ["Status", "Active", "#047857"],
              ])}
              ${primaryBtn(`${APP_URL}/dashboard`, "Go to dashboard")}`,
            ),
          );
          break;
        }

        case "subscription.paused":
          if (subscription.status === "halted") break; // protect halted row
          subscription.status = "halted";
          subscription.statusReason = "paused";
          break;

        case "subscription.updated":
          if (payload.charge_at) {
            subscription.chargeAt = new Date(payload.charge_at * 1000);
          }
          subscription.statusReason = "updated";
          break;

        default:
          console.warn(`[EVENT] ⚠️ Unhandled event type: ${event}`);
          break;
      }

      // Diff — show only what changed
      const afterUpdate = subscription.toJSON();
      const changes = {};
      for (const key of Object.keys(afterUpdate)) {
        const before = JSON.stringify(beforeUpdate[key]);
        const after = JSON.stringify(afterUpdate[key]);
        if (before !== after) {
          changes[key] = { before: beforeUpdate[key], after: afterUpdate[key] };
        }
      }

      console.log(
        `[DB UPDATE] Fields changed:`,
        JSON.stringify(changes, null, 2),
      );

      await subscription.save();
      console.log(`[DB UPDATE] ✅ Subscription saved successfully`);

      console.log("=========================================");
      console.log(`[WEBHOOK DONE] ID: ${requestId} | Event: ${event}`);
      console.log("=========================================");

      return res.json({ status: "ok" });
    } catch (error) {
      console.error(`[ERROR] Webhook ID: ${requestId}`);
      console.error(`[ERROR] Message: ${error.message}`);
      console.error(`[ERROR] Stack:`, error.stack);
      return res.status(500).json({ message: "Webhook failed" });
    }
  },
);

export default router;