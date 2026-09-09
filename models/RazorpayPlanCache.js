import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RazorpayPlanCache = sequelize.define(
  "RazorpayPlanCache",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    basePlan: { type: DataTypes.ENUM("monthly", "yearly"), allowNull: false },
    discountType: { type: DataTypes.ENUM("percent", "flat"), allowNull: false },
    discountValue: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    razorpayPlanId: { type: DataTypes.STRING, allowNull: false, unique: true },
    amount: { type: DataTypes.INTEGER, allowNull: false }, // paise
  },
  {
    tableName: "razorpay_plan_cache",
    timestamps: true,
    indexes: [
      { unique: true, fields: ["basePlan", "discountType", "discountValue"], name: "razorpay_plan_cache_lookup" },
    ],
  },
);

export default RazorpayPlanCache;
