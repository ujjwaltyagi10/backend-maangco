import UserProgress from "../models/UserProgress.js";

export const getProgress = async (req, res) => {
  try {
    const userId = req.user.id;
    const rows = await UserProgress.findAll({
      where: { userId },
      attributes: ["questionType", "questionId", "action"],
    });

    const result = {
      dsa: { solved: [], bookmarked: [] },
      system_design: { completed: [] },
      frontend: { completed: [] },
      roadmap: { completed: [] },
    };

    for (const row of rows) {
      const { questionType, questionId, action } = row;
      if (questionType === "dsa") {
        if (action === "solved") result.dsa.solved.push(questionId);
        else if (action === "bookmarked") result.dsa.bookmarked.push(questionId);
      } else if (questionType === "system_design") {
        if (action === "completed") result.system_design.completed.push(questionId);
      } else if (questionType === "frontend") {
        if (action === "completed") result.frontend.completed.push(questionId);
      } else if (questionType === "roadmap") {
        if (action === "completed") result.roadmap.completed.push(questionId);
      }
    }

    return res.status(200).json({ success: true, progress: result });
  } catch (error) {
    console.error("getProgress error:", error);
    return res.status(500).json({ success: false, message: "Failed to load progress." });
  }
};

const VALID_TYPES = ["dsa", "system_design", "frontend", "roadmap"];
const VALID_ACTIONS = ["solved", "bookmarked", "completed"];

export const toggleProgress = async (req, res) => {
  try {
    const userId = req.user.id;
    const { questionType, questionId, action, active } = req.body;

    if (!VALID_TYPES.includes(questionType)) {
      return res.status(400).json({ success: false, message: "Invalid questionType." });
    }
    if (!VALID_ACTIONS.includes(action)) {
      return res.status(400).json({ success: false, message: "Invalid action." });
    }
    if (!questionId) {
      return res.status(400).json({ success: false, message: "questionId is required." });
    }

    const qid = String(questionId).slice(0, 200);

    if (active) {
      await UserProgress.upsert({ userId, questionType, questionId: qid, action });
    } else {
      await UserProgress.destroy({ where: { userId, questionType, questionId: qid, action } });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("toggleProgress error:", error);
    return res.status(500).json({ success: false, message: "Failed to update progress." });
  }
};

export const batchProgress = async (req, res) => {
  try {
    const userId = req.user.id;
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "items array is required." });
    }
    if (items.length > 100) {
      return res.status(400).json({ success: false, message: "Maximum 100 items per batch." });
    }

    const toAdd = [];
    const toRemove = [];

    for (const item of items) {
      const { questionType, questionId, action, active } = item;
      if (!VALID_TYPES.includes(questionType) || !VALID_ACTIONS.includes(action) || !questionId) continue;
      const qid = String(questionId).slice(0, 200);
      if (active) {
        toAdd.push({ userId, questionType, questionId: qid, action });
      } else {
        toRemove.push({ questionType, questionId: qid, action });
      }
    }

    // Single bulk upsert for all adds
    if (toAdd.length > 0) {
      await UserProgress.bulkCreate(toAdd, {
        updateOnDuplicate: ["questionType"],
      });
    }

    // Single bulk delete for all removes
    if (toRemove.length > 0) {
      const { Op } = await import("sequelize");
      await UserProgress.destroy({
        where: {
          userId,
          [Op.or]: toRemove.map(({ questionType, questionId, action }) => ({
            questionType,
            questionId,
            action,
          })),
        },
      });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("batchProgress error:", error);
    return res.status(500).json({ success: false, message: "Failed to update progress." });
  }
};
