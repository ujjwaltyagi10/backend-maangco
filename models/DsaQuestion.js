import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

// One row per unique LeetCode question (questionFrontendId is the stable,
// company-independent identity). Company tagging lives inside
// companyFrequencies rather than as separate duplicated rows, so a question
// dropped from one company's refreshed list just loses that one key here —
// it never disappears from the catalog or orphans a user's solved/bookmarked
// progress (which is keyed by questionFrontendId too).
const DsaQuestion = sequelize.define(
  "DsaQuestion",
  {
    questionFrontendId: {
      type: DataTypes.STRING(20),
      primaryKey: true,
    },
    title: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    titleSlug: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    difficulty: {
      type: DataTypes.ENUM("Easy", "Medium", "Hard"),
      allowNull: false,
    },
    topicTags: {
      // [{ name: "Array", slug: "array" }, ...]
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    // Normalized 0-100 score per timeframe, computed from the sum of this
    // question's companyFrequencies values within that timeframe.
    globalFrequency: {
      // { last30d: number|null, last3m: number|null }
      type: DataTypes.JSONB,
      defaultValue: { last30d: null, last3m: null },
    },
    companyFrequencies: {
      // { "Amazon": { last30d: 100.0, last3m: 92.1 }, "Google": { last30d: null, last3m: 100.0 }, ... }
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    // Denormalized count of companyFrequencies keys, kept in sync by the seed
    // script — lets "asked at N+ companies" filter/sort avoid unpacking JSONB.
    companiesAsked: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
  },
  {
    tableName: "dsa_questions",
    timestamps: false,
    indexes: [
      { fields: ["difficulty"], name: "dsa_questions_difficulty" },
      { fields: ["companiesAsked"], name: "dsa_questions_companies_asked" },
    ],
  },
);

export default DsaQuestion;
