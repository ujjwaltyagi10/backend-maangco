import { z } from "zod";

// Validates the text fields of a job application (multer puts these on
// req.body as strings; the resume file itself is validated separately by
// multer's fileFilter/limits in routes/careerRoute.js).
export const applyToCareerRoleSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s-]{7,15}$/, "Enter a valid phone number"),
  linkedinUrl: z
    .string()
    .trim()
    .url("Enter a valid URL")
    .optional()
    .or(z.literal("")),
  coverNote: z.string().trim().max(1000, "Keep it under 1000 characters").optional().or(z.literal("")),
});
