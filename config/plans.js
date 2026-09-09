export const PLANS = [
  {
    id: "monthly",
    label: "Monthly",
    price: 299,
    priceDisplay: "₹299",
    period: "/mo",
    billing: "Billed every month",
    razorpayPlanId: process.env.RAZORPAY_PLAN_MONTHLY || "plan_T2gyT07qyTQsOj",
    isPopular: false,
  },
  {
    id: "yearly",
    label: "Yearly",
    price: 1999,
    priceDisplay: "₹1,999",
    period: "/yr",
    billing: "~₹167/mo · Billed once a year",
    savingsLabel: "Save 44%",
    razorpayPlanId: process.env.RAZORPAY_PLAN_YEARLY || "plan_T2h0yvGm3EwNCW",
    isPopular: true,
  },
];

export function getPlanBasePrice(planId) {
  return PLANS.find((p) => p.id === planId)?.price ?? null;
}

export function getPlanRazorpayId(planId) {
  return PLANS.find((p) => p.id === planId)?.razorpayPlanId ?? null;
}
