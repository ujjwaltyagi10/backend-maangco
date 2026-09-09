import { resolveDiscount, computeDiscountedPrice, getActiveCampaignForPreview } from "../services/discountService.js";
import { getPlanBasePrice } from "../config/plans.js";

// Live preview for the "Have a coupon code?" field in the checkout modal —
// tells the frontend whether the code is valid and what it'd actually charge,
// without creating anything in Razorpay yet (that only happens at /subscription/create).
export const validateCoupon = async (req, res) => {
  try {
    const { code, plan } = req.body;
    if (!code || !plan || !["monthly", "yearly"].includes(plan)) {
      return res.status(400).json({ success: false, message: "code and a valid plan are required" });
    }

    const discount = await resolveDiscount({ userId: req.user.id, plan, couponCode: code });

    if (!discount || discount.source !== "coupon") {
      return res.status(404).json({ success: false, message: "That code isn't valid right now" });
    }

    const basePrice = getPlanBasePrice(plan);
    const discountedPrice = computeDiscountedPrice(plan, discount.discountType, discount.discountValue);

    return res.json({
      success: true,
      data: {
        code: discount.couponCode,
        discountType: discount.discountType,
        discountValue: discount.discountValue,
        basePrice,
        discountedPrice,
      },
    });
  } catch (err) {
    console.error("validateCoupon error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Public — powers the sale banner and an automatic checkout-price preview,
// even for signed-out visitors.
export const getActiveCampaign = async (req, res) => {
  try {
    const campaign = await getActiveCampaignForPreview();
    if (!campaign) return res.json({ success: true, data: null });

    return res.json({
      success: true,
      data: {
        name: campaign.name,
        discountType: campaign.discountType,
        discountValue: campaign.discountValue,
        appliesTo: campaign.appliesTo,
        endsAt: campaign.endsAt,
      },
    });
  } catch (err) {
    console.error("getActiveCampaign error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
