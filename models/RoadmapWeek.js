import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoadmapWeek = sequelize.define(
  "RoadmapWeek",
  {
    id: {
      type: DataTypes.STRING(10),
      primaryKey: true,
    },
    weekNum: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
    title: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    subtitle: {
      type: DataTypes.TEXT,
    },
    numColor: {
      type: DataTypes.STRING(20),
    },
  },
  {
    tableName: "roadmap_weeks",
    timestamps: false,
  },
);

export default RoadmapWeek;
