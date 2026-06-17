import express from "express";

const router = express.Router();

const PLANS = [
  {
    id: "monthly",
    label: "Monthly",
    price: 299,
    priceDisplay: "₹299",
    period: "/mo",
    billing: "Billed every month",
    razorpayPlanId: process.env.RAZORPAY_PLAN_MONTHLY || "plan_T01Boh9qttoKuG",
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
    razorpayPlanId: process.env.RAZORPAY_PLAN_YEARLY || "plan_T01CIwR3aOLUh8",
    isPopular: true,
  },
];

router.get("/", (req, res) => {
  res.set("Cache-Control", "public, max-age=3600");
  res.json({ success: true, plans: PLANS });
});

export default router;
