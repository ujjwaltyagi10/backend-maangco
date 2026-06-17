import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const SystemDesignQuestion = sequelize.define(
  "SystemDesignQuestion",
  {
    id: {
      type: DataTypes.STRING(30),
      primaryKey: true,
    },
    number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    title: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    companies: {
      type: DataTypes.ARRAY(DataTypes.TEXT),
      defaultValue: [],
    },
    frequency: {
      type: DataTypes.ENUM("High", "Medium", "Low"),
      allowNull: false,
    },
    designLevel: {
      type: DataTypes.ENUM("HLD", "LLD", "Both"),
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    timeframe: {
      type: DataTypes.STRING(50),
    },
    articleUrl: {
      type: DataTypes.TEXT,
    },
  },
  {
    tableName: "sd_questions",
    timestamps: false,
    indexes: [
      { fields: ["frequency"], name: "sd_questions_frequency" },
      { fields: ["category"], name: "sd_questions_category" },
      { fields: ["designLevel"], name: "sd_questions_design_level" },
    ],
  },
);

export default SystemDesignQuestion;
