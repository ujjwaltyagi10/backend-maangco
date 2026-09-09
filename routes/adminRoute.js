import express from "express";
import { protect } from "../middlewares/authMiddleware.js";
import { isAdmin, requireMaster, requireSupport, requireContent } from "../middlewares/adminMiddleware.js";
import {
  getStats,
  listUsers, getUser, updateUser, deleteUser,
  listSubscriptions, updateSubscription, createManualSubscription,
  listPayments,
  listDsa, createDsa, updateDsa, deleteDsa,
  listSd, createSd, updateSd, deleteSd,
  listFe, createFe, updateFe, deleteFe,
  listRoadmap, createWeek, updateWeek, deleteWeek, createDay, updateDay, deleteDay,
  listCareerRoles, createCareerRole, updateCareerRole, deleteCareerRole,
} from "../controllers/adminController.js";
import {
  grantUserDiscount, listUserDiscounts,
  listCoupons, createCoupon, updateCoupon, deleteCoupon,
  listCampaigns, createCampaign, updateCampaign, deleteCampaign,
} from "../controllers/discountAdminController.js";

const router = express.Router();

// All routes require a valid token + any admin-type role
router.use(protect, isAdmin);

// ── Master only ───────────────────────────────────────────────────────
router.get("/stats", requireMaster, getStats);

// ── Support + Master (user data) ──────────────────────────────────────
router.get("/users",         requireSupport, listUsers);
router.get("/users/:id",     requireSupport, getUser);
router.put("/users/:id",     requireMaster,  updateUser);          // role/name changes are sensitive
router.delete("/users/:id",  requireMaster,  deleteUser);

router.get("/subscriptions",          requireSupport, listSubscriptions);
router.put("/subscriptions/:id",      requireSupport, updateSubscription);  // support can change sub status
router.post("/subscriptions/manual",  requireMaster,  createManualSubscription);

router.get("/payments", requireSupport, listPayments);

// ── Discounts — personal grants (support + master) ─────────────────────
router.post("/discounts/grant",         requireSupport, grantUserDiscount);
router.get("/discounts/user/:userId",   requireSupport, listUserDiscounts);

// ── Discounts — coupons (support + master) ──────────────────────────────
router.get("/coupons",         requireSupport, listCoupons);
router.post("/coupons",        requireSupport, createCoupon);
router.put("/coupons/:id",     requireSupport, updateCoupon);
router.delete("/coupons/:id",  requireSupport, deleteCoupon);

// ── Discounts — site-wide campaigns (master only — higher stakes) ──────
router.get("/campaigns",         requireMaster, listCampaigns);
router.post("/campaigns",        requireMaster, createCampaign);
router.put("/campaigns/:id",     requireMaster, updateCampaign);
router.delete("/campaigns/:id",  requireMaster, deleteCampaign);

// ── Career roles (HR/ops content — support + master) ──────────────────
router.get("/careers",         requireSupport, listCareerRoles);
router.post("/careers",        requireSupport, createCareerRole);
router.put("/careers/:id",     requireSupport, updateCareerRole);
router.delete("/careers/:id",  requireSupport, deleteCareerRole);

// ── Content Editor + Master (study data) ─────────────────────────────
router.get("/questions/dsa",        requireContent, listDsa);
router.post("/questions/dsa",       requireContent, createDsa);
router.put("/questions/dsa/:id",    requireContent, updateDsa);
router.delete("/questions/dsa/:id", requireContent, deleteDsa);

router.get("/questions/system-design",        requireContent, listSd);
router.post("/questions/system-design",       requireContent, createSd);
router.put("/questions/system-design/:id",    requireContent, updateSd);
router.delete("/questions/system-design/:id", requireContent, deleteSd);

router.get("/questions/frontend",        requireContent, listFe);
router.post("/questions/frontend",       requireContent, createFe);
router.put("/questions/frontend/:id",    requireContent, updateFe);
router.delete("/questions/frontend/:id", requireContent, deleteFe);

router.get("/roadmap",              requireContent, listRoadmap);
router.post("/roadmap/weeks",       requireContent, createWeek);
router.put("/roadmap/weeks/:id",    requireContent, updateWeek);
router.delete("/roadmap/weeks/:id", requireContent, deleteWeek);
router.post("/roadmap/days",        requireContent, createDay);
router.put("/roadmap/days/:id",     requireContent, updateDay);
router.delete("/roadmap/days/:id",  requireContent, deleteDay);

export default router;
