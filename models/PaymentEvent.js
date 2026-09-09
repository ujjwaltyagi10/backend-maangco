import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const PaymentEvent = sequelize.define(
  "PaymentEvent",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    subscriptionId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "subscriptions",
        key: "id",
      },
      onDelete: "CASCADE",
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

    razorpayPaymentId: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },

    razorpaySubscriptionId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    amount: {
      type: DataTypes.INTEGER,
      allowNull: true,
      // stored in paise — ₹299 = 29900
    },

    currency: {
      type: DataTypes.STRING(10),
      defaultValue: "INR",
    },

    status: {
      type: DataTypes.STRING(50),
      allowNull: true,
      // captured, failed, refunded
    },

    eventType: {
      type: DataTypes.STRING(50),
      allowNull: true,
      // subscription.activated, subscription.charged
    },

    discountSource: {
      type: DataTypes.STRING(20),
      allowNull: true,
      // grant, coupon, campaign — null when no discount applied
    },

    discountValue: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },

    couponCode: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
  },
  {
    tableName: "payment_events",
    timestamps: true,
    updatedAt: false,
    underscored: true,
    indexes: [
      { fields: ["user_id"], name: "payment_events_user_id" },
      { fields: ["subscription_id"], name: "payment_events_subscription_id" },
      { fields: ["razorpay_payment_id"], unique: true, name: "payment_events_razorpay_payment_id" },
    ],
  },
);

export default PaymentEvent;
