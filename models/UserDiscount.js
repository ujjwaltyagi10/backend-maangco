import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const UserDiscount = sequelize.define(
  "UserDiscount",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "CASCADE" },
    discountType: { type: DataTypes.ENUM("percent", "flat"), allowNull: false },
    discountValue: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    appliesTo: { type: DataTypes.ENUM("monthly", "yearly", "both"), defaultValue: "both" },
    expiresAt: { type: DataTypes.DATE, allowNull: true },
    redeemed: { type: DataTypes.BOOLEAN, defaultValue: false },
    grantedBy: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" } },
    note: { type: DataTypes.TEXT, allowNull: true },
  },
  {
    tableName: "user_discounts",
    timestamps: true,
    indexes: [{ fields: ["userId"] }],
  },
);

export default UserDiscount;
