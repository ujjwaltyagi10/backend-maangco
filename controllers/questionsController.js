import { Op, fn, col, literal } from "sequelize";
import DsaQuestion from "../models/DsaQuestion.js";
import SystemDesignQuestion from "../models/SystemDesignQuestion.js";
import FrontendQuestion from "../models/FrontendQuestion.js";
import RoadmapWeek from "../models/RoadmapWeek.js";
import RoadmapDay from "../models/RoadmapDay.js";

const DSA_COMPANY_META = {
  Google: { accent: "#4285F4" },
  Meta: { accent: "#0866FF" },
  Amazon: { accent: "#FF9900" },
  Apple: { accent: "#555555" },
  Netflix: { accent: "#E50914" },
  Microsoft: { accent: "#0078D4" },
  Adobe: { accent: "#FF0000" },
  Uber: { accent: "#111111" },
  Flipkart: { accent: "#2874F0" },
  Walmart: { accent: "#0071CE" },
  Atlassian: { accent: "#0052CC" },
  Bloomberg: { accent: "#000000" },
  TikTok: { accent: "#010101" },
  Nvidia: { accent: "#76B900" },
  Salesforce: { accent: "#00A1E0" },
  "Goldman Sachs": { accent: "#0065A4" },
  Citadel: { accent: "#121212" },
  Snowflake: { accent: "#29B5E8" },
  TCS: { accent: "#EE1C25" },
  Airbnb: { accent: "#FF5A5F" },
  Pinterest: { accent: "#E60023" },
  Oracle: { accent: "#C74634" },
  Visa: { accent: "#1A1F71" },
  LinkedIn: { accent: "#0A66C2" },
};

/*
|--------------------------------------------------------------------------
| DSA
|--------------------------------------------------------------------------
*/

export const getDsaCompanies = async (req, res) => {
  try {
    const rows = await DsaQuestion.findAll({
      attributes: [[fn("DISTINCT", col("company")), "company"]],
      raw: true,
    });

    const companies = rows
      .map((r) => r.company)
      .sort()
      .map((name) => ({
        id: name.toLowerCase().replace(/\s+/g, "-"),
        name,
        accent: DSA_COMPANY_META[name]?.accent || "#888888",
      }));

    res.set("Cache-Control", "public, max-age=86400");
    return res.json({ success: true, companies });
  } catch (err) {
    console.error("getDsaCompanies error:", err);
    return res.status(500).json({ success: false, message: "Failed to load companies" });
  }
};

export const getDsaGrouped = async (req, res) => {
  try {
    const rows = await DsaQuestion.findAll({
      order: [["frequency", "DESC"], ["leetcodeId", "ASC"]],
      raw: true,
    });

    // Group by company
    const companyMap = new Map();
    for (const q of rows) {
      if (!companyMap.has(q.company)) {
        companyMap.set(q.company, {
          id: q.company.toLowerCase().replace(/\s+/g, "-"),
          name: q.company,
          accent: DSA_COMPANY_META[q.company]?.accent || "#888888",
          questions: [],
        });
      }
      companyMap.get(q.company).questions.push({
        id: q.id,
        number: q.leetcodeId,
        title: q.title,
        difficulty: q.difficulty,
        frequency: q.frequency,
        tags: q.tags || [],
        url: q.url,
      });
    }

    const companies = Array.from(companyMap.values());

    res.set("Cache-Control", "public, max-age=3600");
    return res.json({ success: true, companies });
  } catch (err) {
    console.error("getDsaGrouped error:", err);
    return res.status(500).json({ success: false, message: "Failed to load DSA data" });
  }
};

export const getDsaQuestions = async (req, res) => {
  try {
    const { company, difficulty, search, tags, page = 1, limit = 200 } = req.query;

    const where = {};

    if (company && company !== "all") {
      const companyName = Object.keys(DSA_COMPANY_META).find(
        (n) => n.toLowerCase().replace(/\s+/g, "-") === company,
      );
      if (companyName) where.company = companyName;
    }

    if (difficulty && difficulty !== "all") {
      where.difficulty = difficulty;
    }

    if (search) {
      where.title = { [Op.iLike]: `%${search}%` };
    }

    if (tags) {
      const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
      if (tagList.length > 0) {
        where.tags = { [Op.overlap]: tagList };
      }
    }

    const offset = (Number(page) - 1) * Number(limit);

    const { count, rows } = await DsaQuestion.findAndCountAll({
      where,
      order: [["frequency", "DESC"], ["leetcodeId", "ASC"]],
      limit: Number(limit),
      offset,
      raw: true,
    });

    return res.json({
      success: true,
      data: rows,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: count,
        totalPages: Math.ceil(count / Number(limit)),
      },
    });
  } catch (err) {
    console.error("getDsaQuestions error:", err);
    return res.status(500).json({ success: false, message: "Failed to load DSA questions" });
  }
};

/*
|--------------------------------------------------------------------------
| System Design
|--------------------------------------------------------------------------
*/

export const getSystemDesignQuestions = async (req, res) => {
  try {
    const { category, frequency, designLevel, search, page = 1, limit = 200 } = req.query;

    const where = {};

    if (category && category !== "all") where.category = category;
    if (frequency && frequency !== "all") where.frequency = frequency;
    if (designLevel && designLevel !== "all") where.designLevel = designLevel;
    if (search) where.title = { [Op.iLike]: `%${search}%` };

    const offset = (Number(page) - 1) * Number(limit);

    const { count, rows } = await SystemDesignQuestion.findAndCountAll({
      where,
      order: [
        [literal("CASE frequency WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END"), "ASC"],
        ["number", "ASC"],
      ],
      limit: Number(limit),
      offset,
      raw: true,
    });

    return res.json({
      success: true,
      data: rows,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: count,
        totalPages: Math.ceil(count / Number(limit)),
      },
    });
  } catch (err) {
    console.error("getSystemDesignQuestions error:", err);
    return res.status(500).json({ success: false, message: "Failed to load SD questions" });
  }
};

/*
|--------------------------------------------------------------------------
| Frontend
|--------------------------------------------------------------------------
*/

export const getFrontendQuestions = async (req, res) => {
  try {
    const { category, difficulty, search, page = 1, limit = 200 } = req.query;

    const where = {};

    if (category && category !== "all") where.category = category;
    if (difficulty && difficulty !== "all") where.difficulty = difficulty;
    if (search) where.text = { [Op.iLike]: `%${search}%` };

    const offset = (Number(page) - 1) * Number(limit);

    const { count, rows } = await FrontendQuestion.findAndCountAll({
      where,
      order: [["number", "ASC"]],
      limit: Number(limit),
      offset,
      raw: true,
    });

    // Map `text` → `prompt` to match the frontend FrontendQuestion type
    const data = rows.map((q) => ({ ...q, prompt: q.text }));

    return res.json({
      success: true,
      data,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: count,
        totalPages: Math.ceil(count / Number(limit)),
      },
    });
  } catch (err) {
    console.error("getFrontendQuestions error:", err);
    return res.status(500).json({ success: false, message: "Failed to load frontend questions" });
  }
};

/*
|--------------------------------------------------------------------------
| Roadmap
|--------------------------------------------------------------------------
*/

export const getRoadmap = async (req, res) => {
  try {
    const weeks = await RoadmapWeek.findAll({
      order: [["weekNum", "ASC"]],
      include: [{ model: RoadmapDay, as: "days", order: [["day", "ASC"]] }],
    });

    res.set("Cache-Control", "public, max-age=86400");
    return res.json({ success: true, weeks });
  } catch (err) {
    console.error("getRoadmap error:", err);
    return res.status(500).json({ success: false, message: "Failed to load roadmap" });
  }
};
