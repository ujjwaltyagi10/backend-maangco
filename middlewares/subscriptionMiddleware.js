import Subscription from "../models/Subscription.js";

const checkSubscription = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const subscription = await Subscription.findOne({
      where: { userId },
      order: [["createdAt", "DESC"]],
    });

    if (!subscription) {
      return res.status(403).json({
        allowed: false,
        reason: "no_subscription",
        message: "No active subscription found",
      });
    }

    const now = new Date();

    /*
    =========================================
    ACTIVE
    =========================================
    */
    if (
      subscription.status === "active" &&
      subscription.currentEnd &&
      now <= new Date(subscription.currentEnd)
    ) {
      req.subscription = subscription;

      return next();
    }

    /*
    =========================================
    GRACE PERIOD (🔥 IMPORTANT)
    =========================================
    */
    if (
      subscription.currentEnd &&
      subscription.graceUntil &&
      now > new Date(subscription.currentEnd) &&
      now <= new Date(subscription.graceUntil)
    ) {
      req.subscription = subscription;

      // Send warning flag to frontend
      req.subscriptionWarning = {
        type: "grace",
        message: "Your subscription has expired. Please renew soon.",
        expiresAt: subscription.graceUntil,
      };

      return next();
    }

    /*
    =========================================
    BLOCKED
    =========================================
    */
    if (subscription.graceUntil && now > new Date(subscription.graceUntil)) {
      return res.status(403).json({
        allowed: false,
        reason: "expired",
        showPayNow: true,
        message: "Subscription expired. Please renew to continue.",
      });
    }

    /*
    =========================================
    FALLBACK (pending / halted / cancelled)
    =========================================
    */
    return res.status(403).json({
      allowed: false,
      reason: subscription.status,
      showPayNow: true,
      message: "Subscription inactive. Please complete payment.",
    });
  } catch (error) {
    console.error("Subscription middleware error:", error.message);

    return res.status(500).json({
      error: "Subscription check failed",
    });
  }
};

export default checkSubscription;
