import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const UserProgress = sequelize.define(
  "UserProgress",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
    },
    questionType: {
      type: DataTypes.ENUM("dsa", "system_design", "frontend", "roadmap"),
      allowNull: false,
    },
    questionId: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    action: {
      type: DataTypes.ENUM("solved", "bookmarked", "completed"),
      allowNull: false,
    },
  },
  {
    tableName: "user_progress",
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ["userId", "questionType", "questionId", "action"],
        name: "user_progress_unique",
      },
      {
        fields: ["userId"],
        name: "user_progress_user_id",
      },
    ],
  },
);

export default UserProgress;
