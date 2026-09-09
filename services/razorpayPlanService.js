import Razorpay from "razorpay";
import RazorpayPlanCache from "../models/RazorpayPlanCache.js";
import { getPlanRazorpayId } from "../config/plans.js";

let _rzp = null;
function getRzp() {
  if (!_rzp) _rzp = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
  return _rzp;
}

function computeDiscountedAmount(baseAmountPaise, discountType, discountValue) {
  const offPaise = discountType === "percent"
    ? Math.round((baseAmountPaise * discountValue) / 100)
    : Math.round(discountValue * 100);
  return Math.max(baseAmountPaise - offPaise, 100); // never below ₹1
}

// Returns a Razorpay plan_id charging the discounted amount for `basePlan`,
// reusing a previously-minted plan for the same (basePlan, discountType, discountValue)
// combination instead of creating a new Razorpay Plan every time.
export async function getOrCreateDiscountedPlanId({ basePlan, discountType, discountValue }) {
  const cached = await RazorpayPlanCache.findOne({ where: { basePlan, discountType, discountValue } });
  if (cached) return cached.razorpayPlanId;

  const baseRazorpayPlanId = getPlanRazorpayId(basePlan);
  if (!baseRazorpayPlanId) throw new Error(`No base Razorpay plan configured for '${basePlan}'`);

  const rzp = getRzp();
  const baseRzPlan = await rzp.plans.fetch(baseRazorpayPlanId);
  const discountedAmount = computeDiscountedAmount(baseRzPlan.item.amount, discountType, discountValue);

  const label = discountType === "percent" ? `${discountValue}% off` : `₹${discountValue} off`;
  const newPlan = await rzp.plans.create({
    period: baseRzPlan.period,
    interval: baseRzPlan.interval,
    item: {
      name: `${baseRzPlan.item.name} — ${label}`,
      amount: discountedAmount,
      currency: baseRzPlan.item.currency || "INR",
    },
    notes: { basePlan, discountType, discountValue: String(discountValue) },
  });

  await RazorpayPlanCache.create({
    basePlan,
    discountType,
    discountValue,
    razorpayPlanId: newPlan.id,
    amount: discountedAmount,
  });

  return newPlan.id;
}
