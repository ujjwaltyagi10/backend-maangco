import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoadmapDay = sequelize.define(
  "RoadmapDay",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    weekId: {
      type: DataTypes.STRING(10),
      allowNull: false,
    },
    day: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    topic: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    subs: {
      type: DataTypes.TEXT,
    },
    tag: {
      type: DataTypes.STRING(20),
    },
  },
  {
    tableName: "roadmap_days",
    timestamps: false,
    indexes: [{ fields: ["weekId"], name: "roadmap_days_week_id" }],
  },
);

export default RoadmapDay;
