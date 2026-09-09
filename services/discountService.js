import { Op } from "sequelize";
import Campaign from "../models/Campaign.js";
import Coupon from "../models/Coupon.js";
import CouponRedemption from "../models/CouponRedemption.js";
import UserDiscount from "../models/UserDiscount.js";
import { getPlanBasePrice } from "../config/plans.js";

function appliesToPlan(plan) {
  return { [Op.or]: [{ appliesTo: plan }, { appliesTo: "both" }] };
}

function rupeeOff(basePrice, discountType, discountValue) {
  if (discountType === "percent") return Math.round((basePrice * discountValue) / 100);
  return Math.min(Number(discountValue), basePrice);
}

async function findActiveCampaign(plan) {
  const now = new Date();
  return Campaign.findOne({
    where: {
      active: true,
      startsAt: { [Op.lte]: now },
      endsAt: { [Op.gte]: now },
      ...appliesToPlan(plan),
    },
    order: [["createdAt", "DESC"]],
  });
}

async function findEligibleGrant(userId, plan) {
  const now = new Date();
  return UserDiscount.findOne({
    where: {
      userId,
      redeemed: false,
      [Op.and]: [
        appliesToPlan(plan),
        { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] },
      ],
    },
    order: [["createdAt", "DESC"]],
  });
}

async function findEligibleCoupon(userId, plan, couponCode) {
  if (!couponCode) return null;
  const code = couponCode.trim().toUpperCase();
  const now = new Date();

  const coupon = await Coupon.findOne({
    where: {
      code,
      active: true,
      [Op.and]: [
        appliesToPlan(plan),
        { [Op.or]: [{ validFrom: null }, { validFrom: { [Op.lte]: now } }] },
        { [Op.or]: [{ validTo: null }, { validTo: { [Op.gte]: now } }] },
      ],
    },
  });
  if (!coupon) return null;

  const underMax = coupon.maxRedemptions === null || coupon.redemptionsCount < coupon.maxRedemptions;
  if (!underMax) return null;

  const userRedemptions = await CouponRedemption.count({ where: { couponId: coupon.id, userId } });
  if (userRedemptions >= coupon.perUserLimit) return null;

  return coupon;
}

// Resolves which discount (if any) applies to this checkout, per the precedence rule:
// an active campaign always wins; otherwise compare a personal grant vs. an entered
// coupon and use whichever gives the bigger discount.
export async function resolveDiscount({ userId, plan, couponCode }) {
  const campaign = await findActiveCampaign(plan);
  if (campaign) {
    return {
      source: "campaign",
      sourceId: campaign.id,
      discountType: campaign.discountType,
      discountValue: Number(campaign.discountValue),
    };
  }

  const [grant, coupon] = await Promise.all([
    findEligibleGrant(userId, plan),
    findEligibleCoupon(userId, plan, couponCode),
  ]);

  const candidates = [];
  if (grant) {
    candidates.push({ source: "grant", sourceId: grant.id, discountType: grant.discountType, discountValue: Number(grant.discountValue) });
  }
  if (coupon) {
    candidates.push({ source: "coupon", sourceId: coupon.id, discountType: coupon.discountType, discountValue: Number(coupon.discountValue), couponCode: coupon.code });
  }
  if (candidates.length === 0) return null;

  const basePrice = getPlanBasePrice(plan) ?? 0;
  candidates.sort((a, b) => rupeeOff(basePrice, b.discountType, b.discountValue) - rupeeOff(basePrice, a.discountType, a.discountValue));
  return candidates[0];
}

// Marks a resolved discount as used — called once payment is verified, never on
// an abandoned checkout, so an unused coupon/grant stays available for a retry.
export async function consumeDiscount(discount, { userId, subscriptionId }) {
  if (!discount) return;
  if (discount.source === "coupon") {
    await Coupon.increment("redemptionsCount", { where: { id: discount.sourceId } });
    await CouponRedemption.create({ couponId: discount.sourceId, userId, subscriptionId });
  } else if (discount.source === "grant") {
    await UserDiscount.update({ redeemed: true }, { where: { id: discount.sourceId } });
  }
  // campaign discounts aren't tied to a specific allotment — nothing to consume
}

export function computeDiscountedPrice(plan, discountType, discountValue) {
  const basePrice = getPlanBasePrice(plan) ?? 0;
  const off = rupeeOff(basePrice, discountType, discountValue);
  return Math.max(basePrice - off, 0);
}

export async function getActiveCampaignForPreview() {
  const now = new Date();
  return Campaign.findOne({
    where: { active: true, startsAt: { [Op.lte]: now }, endsAt: { [Op.gte]: now } },
    order: [["createdAt", "DESC"]],
  });
}
