import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const FrontendQuestion = sequelize.define(
  "FrontendQuestion",
  {
    id: {
      type: DataTypes.STRING(30),
      primaryKey: true,
    },
    number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    difficulty: {
      type: DataTypes.ENUM("Basic", "Intermediate", "Advanced"),
      allowNull: false,
    },
    topic: {
      type: DataTypes.STRING(100),
    },
  },
  {
    tableName: "frontend_questions",
    timestamps: false,
    indexes: [
      { fields: ["category"], name: "fe_questions_category" },
      { fields: ["difficulty"], name: "fe_questions_difficulty" },
    ],
  },
);

export default FrontendQuestion;
