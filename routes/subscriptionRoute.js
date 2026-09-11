

import express from "express";
import Razorpay from "razorpay";
import crypto from "crypto";
import { Op } from "sequelize";
import Subscription from "../models/Subscription.js";
import User from "../models/User.js";
import { protect } from "../middlewares/authMiddleware.js";
import { paymentRateLimiter } from "../middlewares/authRateLimiter.js";
import validate from "../middlewares/validate.js";
import { createSubscriptionSchema, verifySubscriptionSchema } from "../validators/subscriptionValidators.js";
import sendMail from "../utils/sendMail.js";
import { trackEvent } from "../utils/mixpanel.js";
import PaymentEvent from "../models/PaymentEvent.js";
import { resolveDiscount, consumeDiscount } from "../services/discountService.js";
import { getOrCreateDiscountedPlanId } from "../services/razorpayPlanService.js";

const router = express.Router();

let _rzp = null;
function getRzp() {
  if (!_rzp) _rzp = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
  return _rzp;
}
const razorpay = new Proxy({}, { get: (_, prop) => getRzp()[prop] });

/*
=========================================
PLAN IDs — weekly only
Create plans in: Razorpay Dashboard → Subscriptions → Plans
=========================================
*/
const PLAN_IDS = {
  monthly: process.env.RAZORPAY_PLAN_MONTHLY,
  yearly:  process.env.RAZORPAY_PLAN_YEARLY,
};



/*
====================================================
CREATE SUBSCRIPTION
====================================================
*/
router.post("/create", protect, paymentRateLimiter, validate(createSubscriptionSchema), async (req, res) => {
  try {
    const { plan, billing, couponCode } = req.body;
    const userId = req.user.id;

    // Validate plan
    if (!plan || !["monthly", "yearly"].includes(plan)) {
      return res.status(400).json({ error: "Invalid or missing plan" });
    }

    // Block if already active
    const existing = await Subscription.findOne({
      where: { userId, status: "active" },
    });
    if (existing) {
      return res
        .status(409)
        .json({ error: "You already have an active subscription" });
    }

    // Fetch user early — used in all return paths
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const prefill = {
      name: `${user.first_name} ${user.last_name}`.trim(),
      email: user.email,
      contact: user.phone || "",
    };

    // Resolve the discount (if any) that applies to this checkout, per the
    // campaign-overrides-everything / grant-vs-coupon precedence rule.
    const discount = await resolveDiscount({ userId, plan, couponCode });

    // Reuse any existing "created" row for this user + plan + billing — but only
    // if it was created under the same discount context; otherwise the price it
    // was charging is now stale (a coupon was typed in, or a sale started/ended).
    const existingCreated = await Subscription.findOne({
      where: { userId, plan, billing, status: "created" },
    });

    if (existingCreated) {
      const cachedDiscount = existingCreated.metadata?.discount || null;
      const sameDiscount = cachedDiscount?.source === discount?.source
        && cachedDiscount?.sourceId === discount?.sourceId;

      if (sameDiscount) {
        let rzSubReused = null;
        try {
          rzSubReused = await razorpay.subscriptions.fetch(
            existingCreated.razorpaySubscriptionId,
          );
        } catch (_) {}

        const reusableStatuses = ["created", "authenticated"];

        if (rzSubReused && reusableStatuses.includes(rzSubReused.status)) {
          return res.status(201).json({
            subscriptionId: existingCreated.razorpaySubscriptionId,
            keyId: process.env.RAZORPAY_KEY_ID,
            prefill, // ✅ now included
            discount,
          });
        }
      }

      await existingCreated.destroy();
    }

    // Resolve plan ID — the normal plan, unless a discount applies, in which case
    // we mint (or reuse) a discounted sibling plan and charge that instead.
    const planId = discount
      ? await getOrCreateDiscountedPlanId({ basePlan: plan, discountType: discount.discountType, discountValue: discount.discountValue })
      : PLAN_IDS[plan];
    if (!planId) {
      return res.status(400).json({ error: "Plan not found" });
    }

    // Ensure Razorpay customer exists — idempotent, returns existing if email already registered
    let rzCustomerId = user.razorpay_customer_id;
    if (!rzCustomerId) {
      try {
        const customer = await razorpay.customers.create({
          name: `${user.first_name} ${user.last_name}`.trim(),
          email: user.email,
          contact: user.phone || undefined,
          fail_existing: "0",
        });
        rzCustomerId = customer.id;
        await user.update({ razorpay_customer_id: rzCustomerId });
      } catch (customerErr) {
        console.error("[RAZORPAY] Customer create failed:", customerErr.message);
      }
    }

    // 12 monthly cycles = 1 year
    const totalCount = plan === "monthly" ? 120 : 10;

    const rzSub = await razorpay.subscriptions.create({
      plan_id: planId,
      total_count: totalCount,
      customer_notify: 1,
      customer_id: rzCustomerId || undefined,
      notes: { userId, plan, billing },
    });

    await Subscription.create({
      userId,
      razorpaySubscriptionId: rzSub.id,
      plan,
      billing,
      status: "created",
      metadata: discount ? { discount } : null,
    });

    return res.status(201).json({
      subscriptionId: rzSub.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      prefill, // ← use the prefill const, not a new inline object
      discount,
    });
  } catch (error) {
    console.error(
      "Create subscription error:",
      error?.error?.description || error?.message || error,
    );
    return res
      .status(500)
      .json({ error: error?.error?.description || "Server error" });
  }
});

/*
====================================================
VERIFY SUBSCRIPTION
====================================================
*/
router.post("/verify", protect, validate(verifySubscriptionSchema), async (req, res) => {
  try {
    const {
      razorpay_subscription_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (
      !razorpay_subscription_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Verify HMAC signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ error: "Invalid payment signature" });
    }

    const [rzSub, rzPayment, user] = await Promise.all([
      razorpay.subscriptions.fetch(razorpay_subscription_id),
      razorpay.payments.fetch(razorpay_payment_id),
      User.findByPk(req.user.id),
    ]);

    if (!user) return res.status(404).json({ error: "User not found" });

    // Fetch DB row to get billing cycle
    const subRow = await Subscription.findOne({
      where: { razorpaySubscriptionId: razorpay_subscription_id },
    });

    if (!subRow) {
      return res.status(404).json({ error: "Subscription not found in DB" });
    }

    // Fallback date logic
    const currentStart = rzSub.current_start
      ? new Date(rzSub.current_start * 1000)
      : rzPayment.created_at
        ? new Date(rzPayment.created_at * 1000)
        : new Date();

    const currentEnd = rzSub.current_end
      ? new Date(rzSub.current_end * 1000)
      : (() => {
          const d = new Date(currentStart);

          if (subRow.plan === "monthly") {
            d.setMonth(d.getMonth() + 1);
          } else {
            d.setFullYear(d.getFullYear() + 1);
          }

          return d;
        })();

    const chargeAt = rzSub.charge_at
      ? new Date(rzSub.charge_at * 1000)
      : currentEnd;

    // Clean up abandoned "created" rows
    await Subscription.destroy({
      where: {
        userId: req.user.id,
        status: "created",
        razorpaySubscriptionId: { [Op.ne]: razorpay_subscription_id },
      },
    });

    let customerId = rzSub.customer_id || rzPayment.customer_id || null;

    // Razorpay doesn't always return customer_id — create/find by email as safety net
    if (!customerId) {
      try {
        const customer = await razorpay.customers.create({
          name: `${user.first_name} ${user.last_name}`.trim(),
          email: user.email,
          contact: user.phone || undefined,
          fail_existing: "0",
        });
        customerId = customer.id;
      } catch (customerErr) {
        console.error("[RAZORPAY] Customer create/find failed:", customerErr.message);
      }
    }

    // Activate
    await Subscription.update(
      {
        status: "active",
        razorpayCustomerId: customerId,
        currentStart,
        currentEnd,
        chargeAt,
      },
      { where: { razorpaySubscriptionId: razorpay_subscription_id } },
    );

    // Persist customer ID on user for future subscriptions
    if (customerId && !user.razorpay_customer_id) {
      await user.update({ razorpay_customer_id: customerId });
    }

    // Log the payment for billing history
    const discount = subRow.metadata?.discount || null;
    try {
      await PaymentEvent.findOrCreate({
        where: { razorpayPaymentId: razorpay_payment_id },
        defaults: {
          subscriptionId: subRow.id,
          userId: req.user.id,
          razorpayPaymentId: razorpay_payment_id,
          razorpaySubscriptionId: razorpay_subscription_id,
          amount: rzPayment.amount,
          currency: rzPayment.currency || "INR",
          status: rzPayment.status,
          eventType: "subscription.activated",
          discountSource: discount?.source || null,
          discountValue: discount?.discountValue ?? null,
          couponCode: discount?.couponCode || null,
        },
      });
    } catch (paymentEventErr) {
      console.error("[PAYMENT_EVENT] Failed to log:", paymentEventErr.message);
    }

    trackEvent("Subscription Activated", req.user.id, {
      plan: subRow.plan,
      billing: subRow.billing,
      amount: rzPayment.amount / 100,
      currency: rzPayment.currency || "INR",
      discountSource: discount?.source || null,
      discountValue: discount?.discountValue ?? null,
      couponCode: discount?.couponCode || null,
    });

    // Mark the coupon/grant as used — only now that payment is confirmed, so an
    // abandoned checkout never burns a redemption.
    if (discount) {
      try {
        await consumeDiscount(discount, { userId: req.user.id, subscriptionId: subRow.id });
      } catch (discountErr) {
        console.error("[DISCOUNT] Failed to consume:", discountErr.message);
      }
    }

    try {
      await sendMail({
        to: user.email,
        subject: `✅ Subscription Activated — LCAuth`,
        html: `
<div style="max-width:600px;margin:auto;background:#ffffff;border-radius:12px;border:1px solid #e5e5e5;font-family:Arial,sans-serif;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.06);">
  <div style="background:#111827;padding:25px;text-align:center;color:#ffffff;">
    <h2 style="margin:0;font-size:22px;">Subscription Activated</h2>
    <p style="margin:6px 0 0;font-size:14px;opacity:0.85;">Welcome to MAANGco</p>
  </div>
  <div style="padding:25px;">
    <p style="font-size:14px;">Hi <strong>${user.first_name}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;">Your subscription has been successfully activated.</p>
  </div>
  <div style="padding:0 25px 25px;">
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px;border:1px solid #eee;"><strong>Plan</strong></td><td style="padding:8px;border:1px solid #eee;text-transform:capitalize;">${subRow.plan}</td></tr>
      <tr><td style="padding:8px;border:1px solid #eee;"><strong>Billing</strong></td><td style="padding:8px;border:1px solid #eee;text-transform:capitalize;">${subRow.billing}</td></tr>
      <tr><td style="padding:8px;border:1px solid #eee;"><strong>Next Renewal</strong></td><td style="padding:8px;border:1px solid #eee;">${currentEnd.toDateString()}</td></tr>
    </table>
  </div>
  <div style="padding:20px;text-align:center;font-size:12px;color:#888;background:#f9fafb;">
    This is an automated confirmation from <strong>MAANGco</strong>. Please do not reply.
  </div>
</div>`,
      });
    } catch (mailErr) {
      console.error("Subscription confirmation email failed:", mailErr.message);
    }

    return res.json({ success: true });
  } catch (error) {
    console.error(
      "Verify subscription error:",
      error?.error?.description || error?.message || error,
    );
    return res
      .status(500)
      .json({ error: error?.error?.description || "Server error" });
  }
});

/*
====================================================
GET MY SUBSCRIPTION
====================================================
*/
router.get("/me", protect, async (req, res) => {
  try {
    const sub = await Subscription.findOne({
      where: { userId: req.user.id, status: "active" },
      order: [["createdAt", "DESC"]],
    });

    if (!sub) {
      return res.json({ subscription: null, isActive: false });
    }

    const now = new Date();
    const isActive =
      sub.status === "active" &&
      sub.currentEnd &&
      new Date(sub.currentEnd) > now;

    const inGrace =
      !isActive &&
      sub.graceUntil &&
      new Date(sub.graceUntil) > now;

    return res.json({
      subscription: {
        plan: sub.plan,
        billing: sub.billing,
        status: sub.status,
        isActive: isActive || inGrace,
        inGrace: !!inGrace,
        expiresAt: sub.currentEnd,
        graceUntil: sub.graceUntil || null,
      },
    });
  } catch (error) {
    console.error("Get subscription error:", error.message);
    return res.status(500).json({ error: "Server error" });
  }
});



/*
====================================================
REACTIVATE SUBSCRIPTION (HALTED → NEW SUBSCRIPTION)
====================================================
*/
router.post("/reactivate", protect, async (req, res) => {
  try {
    const userId = req.user.id;

    // 1. Find the halted subscription
    const sub = await Subscription.findOne({
      where: { userId, status: "halted" },
      order: [["createdAt", "DESC"]],
    });

    if (!sub) {
      return res.status(404).json({
        error: "No halted subscription found to reactivate",
      });
    }

    // 2. Fetch user early — needed for prefill + customer_id
    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const prefill = {
      name: `${user.first_name} ${user.last_name}`.trim(),
      email: user.email,
      contact: user.phone || "",
    };

    // 3. Reuse existing "created" row if user dismissed popup before paying
    const existingCreated = await Subscription.findOne({
      where: { userId, plan: sub.plan, billing: sub.billing, status: "created" },
    });

    if (existingCreated) {
      // Verify it's still valid on Razorpay side
      let rzSubReused = null;
      try {
        rzSubReused = await razorpay.subscriptions.fetch(
          existingCreated.razorpaySubscriptionId,
        );
      } catch (_) {}

      if (
        rzSubReused &&
        ["created", "authenticated"].includes(rzSubReused.status)
      ) {
        return res.status(201).json({
          subscriptionId: existingCreated.razorpaySubscriptionId,
          keyId: process.env.RAZORPAY_KEY_ID,
          prefill,
        });
      }

      // Stale on Razorpay side — destroy and recreate fresh
      // await existingCreated.destroy();

      // 🧹 Clean any leftover "created" rows before creating new one
      await Subscription.destroy({
        where: {
          userId,
          plan: sub.plan,
          billing: sub.billing,
          status: "created",
        },
      });
    }

    // 4. Resolve plan ID
    const planId = PLAN_IDS[sub.plan];
    if (!planId) {
      return res.status(400).json({ error: "Plan not found" });
    }

    // Ensure Razorpay customer exists
    let rzCustomerId = user.razorpay_customer_id;
    if (!rzCustomerId) {
      try {
        const customer = await razorpay.customers.create({
          name: `${user.first_name} ${user.last_name}`.trim(),
          email: user.email,
          contact: user.phone || undefined,
          fail_existing: "0",
        });
        rzCustomerId = customer.id;
        await user.update({ razorpay_customer_id: rzCustomerId });
      } catch (customerErr) {
        console.error("[RAZORPAY] Customer create failed:", customerErr.message);
      }
    }

    const totalCount = sub.plan === "monthly" ? 120 : 10;

    // 5. Create fresh Razorpay subscription
    const rzSub = await razorpay.subscriptions.create({
      plan_id: planId,
      total_count: totalCount,
      customer_notify: 1,
      customer_id: rzCustomerId || undefined,
      notes: { userId, plan: sub.plan, billing: sub.billing },
    });

    // 6. Save as "created" — webhook will update to "active" on payment success
    //    Without this row, the webhook finds nothing and silently skips the update
    await Subscription.create({
      userId,
      razorpaySubscriptionId: rzSub.id,
      plan: sub.plan,
      billing: sub.billing,
      status: "created",
    });

    return res.status(201).json({
      subscriptionId: rzSub.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      prefill,
    });
  } catch (error) {
    console.error(
      "Reactivate subscription error:",
      error?.error?.description || error?.message || JSON.stringify(error),
    );
    return res.status(500).json({
      error: error?.error?.description || "Failed to reactivate subscription",
    });
  }
});

export default router;