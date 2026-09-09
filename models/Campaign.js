import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Campaign = sequelize.define(
  "Campaign",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    discountType: { type: DataTypes.ENUM("percent", "flat"), allowNull: false },
    discountValue: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    appliesTo: { type: DataTypes.ENUM("monthly", "yearly", "both"), defaultValue: "both" },
    startsAt: { type: DataTypes.DATE, allowNull: false },
    endsAt: { type: DataTypes.DATE, allowNull: false },
    active: { type: DataTypes.BOOLEAN, defaultValue: true },
    createdBy: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" } },
  },
  {
    tableName: "campaigns",
    timestamps: true,
    indexes: [{ fields: ["active"] }, { fields: ["startsAt", "endsAt"] }],
  },
);

export default Campaign;
