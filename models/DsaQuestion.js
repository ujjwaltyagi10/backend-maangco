import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const DsaQuestion = sequelize.define(
  "DsaQuestion",
  {
    id: {
      type: DataTypes.STRING(120),
      primaryKey: true,
    },
    leetcodeId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    company: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    title: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    difficulty: {
      type: DataTypes.ENUM("Easy", "Medium", "Hard"),
      allowNull: false,
    },
    frequency: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    tags: {
      type: DataTypes.ARRAY(DataTypes.TEXT),
      defaultValue: [],
    },
    url: {
      type: DataTypes.TEXT,
    },
  },
  {
    tableName: "dsa_questions",
    timestamps: false,
    indexes: [
      { fields: ["company"], name: "dsa_questions_company" },
      { fields: ["leetcodeId"], name: "dsa_questions_leetcode_id" },
      { fields: ["difficulty"], name: "dsa_questions_difficulty" },
    ],
  },
);

export default DsaQuestion;
