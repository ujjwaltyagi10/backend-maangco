import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

// A job listing shown on the public /career page. `active` lets an admin
// unpublish a role without deleting its history.
const CareerRole = sequelize.define(
  "CareerRole",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING,
      allowNull: false,
      // e.g. "Full Time", "Internship", "Part Time", "Contract"
    },
    experience: {
      type: DataTypes.STRING,
      allowNull: true,
      // e.g. "2-5 yrs experience" — optional (interns typically don't need this)
    },
    location: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },

    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },

    createdBy: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
    },
  },
  {
    tableName: "career_roles",
    timestamps: true,
    indexes: [{ fields: ["active"] }],
  },
);

export default CareerRole;
