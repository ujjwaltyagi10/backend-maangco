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

export const toggleProgress = async (req, res) => {
  try {
    const userId = req.user.id;
    const { questionType, questionId, action, active } = req.body;

    const validTypes = ["dsa", "system_design", "frontend", "roadmap"];
    const validActions = ["solved", "bookmarked", "completed"];

    if (!validTypes.includes(questionType)) {
      return res.status(400).json({ success: false, message: "Invalid questionType." });
    }
    if (!validActions.includes(action)) {
      return res.status(400).json({ success: false, message: "Invalid action." });
    }
    if (!questionId) {
      return res.status(400).json({ success: false, message: "questionId is required." });
    }

    const qid = String(questionId);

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
