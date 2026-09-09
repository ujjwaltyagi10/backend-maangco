import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const CouponRedemption = sequelize.define(
  "CouponRedemption",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    couponId: { type: DataTypes.UUID, allowNull: false, references: { model: "coupons", key: "id" }, onDelete: "CASCADE" },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "CASCADE" },
    subscriptionId: { type: DataTypes.UUID, allowNull: true, references: { model: "subscriptions", key: "id" } },
  },
  {
    tableName: "coupon_redemptions",
    timestamps: true,
    updatedAt: false,
    indexes: [
      { fields: ["couponId"] },
      { fields: ["userId"] },
      { fields: ["couponId", "userId"] },
    ],
  },
);

export default CouponRedemption;
