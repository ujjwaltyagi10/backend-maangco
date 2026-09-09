import { z } from "zod";

export const createSubscriptionSchema = z.object({
  plan: z.enum(["monthly", "yearly"], { message: "Plan must be monthly or yearly" }),
  billing: z.enum(["monthly", "yearly"]).optional(),
  couponCode: z.string().trim().max(50).optional(),
});

export const verifySubscriptionSchema = z.object({
  razorpay_payment_id: z.string().min(1, "Payment ID is required"),
  razorpay_subscription_id: z.string().min(1, "Subscription ID is required"),
  razorpay_signature: z.string().min(1, "Signature is required"),
});
