import { Op } from "sequelize";
import { randomUUID } from "crypto";
import User from "../models/User.js";
import Subscription from "../models/Subscription.js";
import PaymentEvent from "../models/PaymentEvent.js";
import CareerRole from "../models/CareerRole.js";
import DsaQuestion from "../models/DsaQuestion.js";
import SystemDesignQuestion from "../models/SystemDesignQuestion.js";
import FrontendQuestion from "../models/FrontendQuestion.js";
import RoadmapWeek from "../models/RoadmapWeek.js";
import RoadmapDay from "../models/RoadmapDay.js";
import sequelize from "../config/database.js";

const paginate = (req) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  return { limit, offset: (page - 1) * limit, page };
};

const paginatedResponse = (res, rows, count, page, limit) =>
  res.json({ success: true, data: rows, pagination: { total: count, page, limit, pages: Math.ceil(count / limit) } });

/* ─────────────────────────────────────────────
   STATS
───────────────────────────────────────────── */
export const getStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalSubscriptions,
      activeSubscriptions,
      totalRevenue,
      dsaCount,
      sdCount,
      feCount,
      roadmapCount,
    ] = await Promise.all([
      User.count(),
      Subscription.count(),
      Subscription.count({ where: { status: "active" } }),
      PaymentEvent.sum("amount"),
      DsaQuestion.count(),
      SystemDesignQuestion.count(),
      FrontendQuestion.count(),
      RoadmapDay.count(),
    ]);

    const recentUsers = await User.findAll({
      attributes: ["id", "first_name", "last_name", "email", "provider", "createdAt"],
      order: [["createdAt", "DESC"]],
      limit: 5,
    });

    const recentPayments = await PaymentEvent.findAll({
      include: [{ model: User, as: "user", attributes: ["first_name", "last_name", "email"] }],
      order: [["createdAt", "DESC"]],
      limit: 5,
    });

    return res.json({
      success: true,
      stats: {
        totalUsers,
        totalSubscriptions,
        activeSubscriptions,
        totalRevenue: totalRevenue || 0,
        dsaCount,
        sdCount,
        feCount,
        roadmapCount,
      },
      recentUsers,
      recentPayments,
    });
  } catch (err) {
    console.error("Admin stats error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   USERS
───────────────────────────────────────────── */
export const listUsers = async (req, res) => {
  try {
    const { limit, offset, page } = paginate(req);
    const { search, role, provider } = req.query;

    const where = {};
    if (search) {
      where[Op.or] = [
        { email: { [Op.iLike]: `%${search}%` } },
        { first_name: { [Op.iLike]: `%${search}%` } },
        { last_name: { [Op.iLike]: `%${search}%` } },
      ];
    }
    if (role) where.role = role;
    if (provider) where.provider = provider;

    const { count, rows } = await User.findAndCountAll({
      where,
      attributes: ["id", "first_name", "last_name", "email", "role", "provider", "is_email_verified", "last_login_at", "createdAt", "razorpay_customer_id"],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    return paginatedResponse(res, rows, count, page, limit);
  } catch (err) {
    console.error("Admin listUsers error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const getUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: { exclude: ["password", "refresh_token_hash", "otp_hash"] },
      include: [
        { model: Subscription, as: "subscriptions", order: [["createdAt", "DESC"]] },
        { model: PaymentEvent, as: "payments", order: [["createdAt", "DESC"]], limit: 10 },
      ],
    });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    return res.json({ success: true, data: user });
  } catch (err) {
    console.error("Admin getUser error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const updateUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const allowed = ["role", "first_name", "last_name", "phone"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    await user.update(updates);
    return res.json({ success: true, data: user });
  } catch (err) {
    console.error("Admin updateUser error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const deleteUser = async (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ success: false, message: "Cannot delete your own account" });
    }
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    await user.destroy();
    return res.json({ success: true, message: "User deleted" });
  } catch (err) {
    console.error("Admin deleteUser error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   SUBSCRIPTIONS
───────────────────────────────────────────── */
export const listSubscriptions = async (req, res) => {
  try {
    const { limit, offset, page } = paginate(req);
    const { status, search } = req.query;

    const where = {};
    if (status) where.status = status;

    const userWhere = {};
    if (search) {
      userWhere[Op.or] = [
        { email: { [Op.iLike]: `%${search}%` } },
        { first_name: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { count, rows } = await Subscription.findAndCountAll({
      where,
      include: [{ model: User, as: "user", attributes: ["id", "first_name", "last_name", "email"], where: Object.keys(userWhere).length ? userWhere : undefined }],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    return paginatedResponse(res, rows, count, page, limit);
  } catch (err) {
    console.error("Admin listSubscriptions error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const updateSubscription = async (req, res) => {
  try {
    const sub = await Subscription.findByPk(req.params.id);
    if (!sub) return res.status(404).json({ success: false, message: "Subscription not found" });

    const allowed = ["status", "statusReason", "currentEnd", "graceUntil", "cancelAt"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    await sub.update(updates);
    return res.json({ success: true, data: sub });
  } catch (err) {
    console.error("Admin updateSubscription error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createManualSubscription = async (req, res) => {
  try {
    const { userId, plan, billing, months } = req.body;
    if (!userId || !plan) return res.status(400).json({ success: false, message: "userId and plan required" });

    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    await Subscription.update({ status: "cancelled" }, { where: { userId, status: "active" } });

    const now = new Date();
    const end = new Date(now);
    end.setMonth(end.getMonth() + (months || (plan === "yearly" ? 12 : 1)));

    const sub = await Subscription.create({
      userId,
      razorpaySubscriptionId: `manual_${randomUUID()}`,
      plan,
      billing: billing || plan,
      status: "active",
      currentStart: now,
      currentEnd: end,
      chargeAt: end,
    });

    return res.status(201).json({ success: true, data: sub });
  } catch (err) {
    console.error("Admin createManualSubscription error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   PAYMENT EVENTS
───────────────────────────────────────────── */
export const listPayments = async (req, res) => {
  try {
    const { limit, offset, page } = paginate(req);
    const { search } = req.query;

    const userWhere = {};
    if (search) {
      userWhere[Op.or] = [
        { email: { [Op.iLike]: `%${search}%` } },
        { first_name: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { count, rows } = await PaymentEvent.findAndCountAll({
      include: [
        { model: User, as: "user", attributes: ["id", "first_name", "last_name", "email"], where: Object.keys(userWhere).length ? userWhere : undefined },
        { model: Subscription, as: "subscription", attributes: ["plan", "billing"] },
      ],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    return paginatedResponse(res, rows, count, page, limit);
  } catch (err) {
    console.error("Admin listPayments error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   DSA QUESTIONS
───────────────────────────────────────────── */
export const listDsa = async (req, res) => {
  try {
    const { limit, offset, page } = paginate(req);
    const { search, company, difficulty } = req.query;
    const where = {};
    if (company) where.company = company;
    if (difficulty) where.difficulty = difficulty;
    if (search) where[Op.or] = [
      { title: { [Op.iLike]: `%${search}%` } },
      { company: { [Op.iLike]: `%${search}%` } },
    ];

    const { count, rows } = await DsaQuestion.findAndCountAll({
      where, order: [["company", "ASC"], ["frequency", "DESC"]], limit, offset,
    });
    return paginatedResponse(res, rows, count, page, limit);
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createDsa = async (req, res) => {
  try {
    const { id, leetcodeId, company, title, difficulty, frequency, tags, url } = req.body;
    const q = await DsaQuestion.create({ id, leetcodeId, company, title, difficulty, frequency: frequency || 0, tags: tags || [], url });
    return res.status(201).json({ success: true, data: q });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateDsa = async (req, res) => {
  try {
    const q = await DsaQuestion.findByPk(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: "Not found" });
    await q.update(req.body);
    return res.json({ success: true, data: q });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteDsa = async (req, res) => {
  try {
    const q = await DsaQuestion.findByPk(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: "Not found" });
    await q.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   SYSTEM DESIGN QUESTIONS
───────────────────────────────────────────── */
export const listSd = async (req, res) => {
  try {
    const { limit, offset, page } = paginate(req);
    const { search, category, frequency, designLevel } = req.query;
    const where = {};
    if (category) where.category = category;
    if (frequency) where.frequency = frequency;
    if (designLevel) where.designLevel = designLevel;
    if (search) where.title = { [Op.iLike]: `%${search}%` };

    const { count, rows } = await SystemDesignQuestion.findAndCountAll({
      where, order: [["number", "ASC"]], limit, offset,
    });
    return paginatedResponse(res, rows, count, page, limit);
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createSd = async (req, res) => {
  try {
    const q = await SystemDesignQuestion.create(req.body);
    return res.status(201).json({ success: true, data: q });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateSd = async (req, res) => {
  try {
    const q = await SystemDesignQuestion.findByPk(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: "Not found" });
    await q.update(req.body);
    return res.json({ success: true, data: q });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteSd = async (req, res) => {
  try {
    const q = await SystemDesignQuestion.findByPk(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: "Not found" });
    await q.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   FRONTEND QUESTIONS
───────────────────────────────────────────── */
export const listFe = async (req, res) => {
  try {
    const { limit, offset, page } = paginate(req);
    const { search, category, difficulty } = req.query;
    const where = {};
    if (category) where.category = category;
    if (difficulty) where.difficulty = difficulty;
    if (search) where.text = { [Op.iLike]: `%${search}%` };

    const { count, rows } = await FrontendQuestion.findAndCountAll({
      where, order: [["number", "ASC"]], limit, offset,
    });
    return paginatedResponse(res, rows, count, page, limit);
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createFe = async (req, res) => {
  try {
    const q = await FrontendQuestion.create(req.body);
    return res.status(201).json({ success: true, data: q });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateFe = async (req, res) => {
  try {
    const q = await FrontendQuestion.findByPk(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: "Not found" });
    await q.update(req.body);
    return res.json({ success: true, data: q });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteFe = async (req, res) => {
  try {
    const q = await FrontendQuestion.findByPk(req.params.id);
    if (!q) return res.status(404).json({ success: false, message: "Not found" });
    await q.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   ROADMAP
───────────────────────────────────────────── */
export const listRoadmap = async (req, res) => {
  try {
    const weeks = await RoadmapWeek.findAll({
      include: [{ model: RoadmapDay, as: "days", order: [["day", "ASC"]] }],
      order: [["weekNum", "ASC"]],
    });
    return res.json({ success: true, data: weeks });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createWeek = async (req, res) => {
  try {
    const week = await RoadmapWeek.create(req.body);
    return res.status(201).json({ success: true, data: week });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateWeek = async (req, res) => {
  try {
    const week = await RoadmapWeek.findByPk(req.params.id);
    if (!week) return res.status(404).json({ success: false, message: "Not found" });
    await week.update(req.body);
    return res.json({ success: true, data: week });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteWeek = async (req, res) => {
  try {
    const week = await RoadmapWeek.findByPk(req.params.id);
    if (!week) return res.status(404).json({ success: false, message: "Not found" });
    await week.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createDay = async (req, res) => {
  try {
    const day = await RoadmapDay.create(req.body);
    return res.status(201).json({ success: true, data: day });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const updateDay = async (req, res) => {
  try {
    const day = await RoadmapDay.findByPk(req.params.id);
    if (!day) return res.status(404).json({ success: false, message: "Not found" });
    await day.update(req.body);
    return res.json({ success: true, data: day });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteDay = async (req, res) => {
  try {
    const day = await RoadmapDay.findByPk(req.params.id);
    if (!day) return res.status(404).json({ success: false, message: "Not found" });
    await day.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/* ─────────────────────────────────────────────
   CAREER ROLES — /career page listings
───────────────────────────────────────────── */
export const listCareerRoles = async (req, res) => {
  try {
    const rows = await CareerRole.findAll({ order: [["createdAt", "ASC"]] });
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Admin listCareerRoles error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const createCareerRole = async (req, res) => {
  try {
    const { title, type, experience, location, description, active } = req.body;
    if (!title || !type || !location || !description) {
      return res.status(400).json({ success: false, message: "title, type, location, and description are required" });
    }

    const role = await CareerRole.create({
      title,
      type,
      experience: experience || null,
      location,
      description,
      active: active ?? true,
      createdBy: req.user.id,
    });

    return res.status(201).json({ success: true, data: role });
  } catch (err) {
    console.error("Admin createCareerRole error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const updateCareerRole = async (req, res) => {
  try {
    const role = await CareerRole.findByPk(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: "Role not found" });

    const allowed = ["title", "type", "experience", "location", "description", "active"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    await role.update(updates);
    return res.json({ success: true, data: role });
  } catch (err) {
    console.error("Admin updateCareerRole error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const deleteCareerRole = async (req, res) => {
  try {
    const role = await CareerRole.findByPk(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: "Role not found" });
    await role.destroy();
    return res.json({ success: true, message: "Deleted" });
  } catch (err) {
    console.error("Admin deleteCareerRole error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
