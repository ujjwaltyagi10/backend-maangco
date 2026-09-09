import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Coupon = sequelize.define(
  "Coupon",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    discountType: { type: DataTypes.ENUM("percent", "flat"), allowNull: false },
    discountValue: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    appliesTo: { type: DataTypes.ENUM("monthly", "yearly", "both"), defaultValue: "both" },
    maxRedemptions: { type: DataTypes.INTEGER, allowNull: true },
    redemptionsCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    perUserLimit: { type: DataTypes.INTEGER, defaultValue: 1 },
    validFrom: { type: DataTypes.DATE, allowNull: true },
    validTo: { type: DataTypes.DATE, allowNull: true },
    active: { type: DataTypes.BOOLEAN, defaultValue: true },
    createdBy: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" } },
    note: { type: DataTypes.TEXT, allowNull: true },
  },
  {
    tableName: "coupons",
    timestamps: true,
    hooks: {
      beforeValidate: (coupon) => {
        if (coupon.code) coupon.code = coupon.code.trim().toUpperCase();
      },
    },
  },
);

export default Coupon;
