import Coupon from "../models/Coupon.js";
import UserDiscount from "../models/UserDiscount.js";
import Campaign from "../models/Campaign.js";
import User from "../models/User.js";

const DISCOUNT_TYPES = ["percent", "flat"];
const APPLIES_TO = ["monthly", "yearly", "both"];

function validateDiscountFields({ discountType, discountValue, appliesTo }) {
  if (!DISCOUNT_TYPES.includes(discountType)) return "discountType must be 'percent' or 'flat'";
  if (typeof discountValue !== "number" || discountValue <= 0) return "discountValue must be a positive number";
  if (discountType === "percent" && discountValue > 100) return "Percent discount can't exceed 100";
  if (appliesTo !== undefined && !APPLIES_TO.includes(appliesTo)) return "appliesTo must be 'monthly', 'yearly', or 'both'";
  return null;
}

/* ─────────────────────────────────────────────
   PERSONAL GRANTS (sales-team one-click discount)
───────────────────────────────────────────── */
export const grantUserDiscount = async (req, res) => {
  try {
    const { userId, discountType, discountValue, appliesTo, expiresAt, note } = req.body;
    if (!userId) return res.status(400).json({ success: false, message: "userId is required" });

    const fieldError = validateDiscountFields({ discountType, discountValue, appliesTo });
    if (fieldError) return res.status(400).json({ success: false, message: fieldError });

    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const grant = await UserDiscount.create({
      userId,
      discountType,
      discountValue,
      appliesTo: appliesTo || "both",
      expiresAt: expiresAt || null,
      note: note || null,
      grantedBy: req.user.id,
    });

    return res.status(201).json({ success: true, data: grant });
  } catch (err) {
    console.error("Admin grantUserDiscount error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const listUserDiscounts = async (req, res) => {
  try {
    const grants = await UserDiscount.findAll({
      where: { userId: req.params.userId },
      order: [["createdAt", "DESC"]],
    });
    return res.json({ success: true, data: grants });
  } catch (err) {
    console.error("Admin listUserDiscounts error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   COUPONS (self-serve codes)
───────────────────────────────────────────── */
export const listCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.findAll({ order: [["createdAt", "DESC"]] });
    return res.json({ success: true, data: coupons });
  } catch (err) {
    console.error("Admin listCoupons error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createCoupon = async (req, res) => {
  try {
    const { code, discountType, discountValue, appliesTo, maxRedemptions, perUserLimit, validFrom, validTo, note } = req.body;
    if (!code) return res.status(400).json({ success: false, message: "code is required" });

    const fieldError = validateDiscountFields({ discountType, discountValue, appliesTo });
    if (fieldError) return res.status(400).json({ success: false, message: fieldError });

    const coupon = await Coupon.create({
      code,
      discountType,
      discountValue,
      appliesTo: appliesTo || "both",
      maxRedemptions: maxRedemptions ?? null,
      perUserLimit: perUserLimit ?? 1,
      validFrom: validFrom || null,
      validTo: validTo || null,
      note: note || null,
      createdBy: req.user.id,
    });

    return res.status(201).json({ success: true, data: coupon });
  } catch (err) {
    if (err.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "A coupon with that code already exists" });
    }
    console.error("Admin createCoupon error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const updateCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findByPk(req.params.id);
    if (!coupon) return res.status(404).json({ success: false, message: "Coupon not found" });

    const allowed = ["discountType", "discountValue", "appliesTo", "maxRedemptions", "perUserLimit", "validFrom", "validTo", "active", "note"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.discountType || updates.discountValue !== undefined || updates.appliesTo) {
      const fieldError = validateDiscountFields({
        discountType: updates.discountType ?? coupon.discountType,
        discountValue: updates.discountValue ?? Number(coupon.discountValue),
        appliesTo: updates.appliesTo,
      });
      if (fieldError) return res.status(400).json({ success: false, message: fieldError });
    }

    await coupon.update(updates);
    return res.json({ success: true, data: coupon });
  } catch (err) {
    console.error("Admin updateCoupon error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const deleteCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findByPk(req.params.id);
    if (!coupon) return res.status(404).json({ success: false, message: "Coupon not found" });
    await coupon.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    console.error("Admin deleteCoupon error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   CAMPAIGNS (site-wide sales — master only)
───────────────────────────────────────────── */
export const listCampaigns = async (req, res) => {
  try {
    const campaigns = await Campaign.findAll({ order: [["createdAt", "DESC"]] });
    return res.json({ success: true, data: campaigns });
  } catch (err) {
    console.error("Admin listCampaigns error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createCampaign = async (req, res) => {
  try {
    const { name, discountType, discountValue, appliesTo, startsAt, endsAt } = req.body;
    if (!name || !startsAt || !endsAt) {
      return res.status(400).json({ success: false, message: "name, startsAt, and endsAt are required" });
    }
    if (new Date(endsAt) <= new Date(startsAt)) {
      return res.status(400).json({ success: false, message: "endsAt must be after startsAt" });
    }

    const fieldError = validateDiscountFields({ discountType, discountValue, appliesTo });
    if (fieldError) return res.status(400).json({ success: false, message: fieldError });

    const campaign = await Campaign.create({
      name,
      discountType,
      discountValue,
      appliesTo: appliesTo || "both",
      startsAt,
      endsAt,
      createdBy: req.user.id,
    });

    return res.status(201).json({ success: true, data: campaign });
  } catch (err) {
    console.error("Admin createCampaign error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const updateCampaign = async (req, res) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ success: false, message: "Campaign not found" });

    const allowed = ["name", "discountType", "discountValue", "appliesTo", "startsAt", "endsAt", "active"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.discountType || updates.discountValue !== undefined || updates.appliesTo) {
      const fieldError = validateDiscountFields({
        discountType: updates.discountType ?? campaign.discountType,
        discountValue: updates.discountValue ?? Number(campaign.discountValue),
        appliesTo: updates.appliesTo,
      });
      if (fieldError) return res.status(400).json({ success: false, message: fieldError });
    }

    await campaign.update(updates);
    return res.json({ success: true, data: campaign });
  } catch (err) {
    console.error("Admin updateCampaign error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const deleteCampaign = async (req, res) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ success: false, message: "Campaign not found" });
    await campaign.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    console.error("Admin deleteCampaign error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
