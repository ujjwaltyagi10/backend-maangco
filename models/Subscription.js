import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Subscription = sequelize.define(
  "subscription",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    /*
    =========================================
    RAZORPAY INFO
    =========================================
    */
    razorpaySubscriptionId: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },
    razorpayCustomerId: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    /*
    =========================================
    PLAN INFO
    =========================================
    */
    plan: {
      type: DataTypes.ENUM("monthly", "yearly"),
      allowNull: false,
    },

    billing: {
      type: DataTypes.ENUM("monthly", "yearly"),
      allowNull: false,
    },

    /*
    =========================================
    STATUS (Mapped with Razorpay)
    =========================================
    */
    status: {
      type: DataTypes.ENUM(
        "created",
        "authenticated",
        "active",
        "pending",
        "halted",
        "cancelled",
        "completed",
        "expired",
      ),
      defaultValue: "created",
    },
    statusReason: {
      type: DataTypes.STRING,
      allowNull: true,
      // e.g. "payment_failed", "retry_exceeded", "manual_cancel"
    },

    /*
    =========================================
    BILLING DATES
    =========================================
    */
    currentStart: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    currentEnd: {
      type: DataTypes.DATE,
      allowNull: true,
      // MUST NOT be null when active
    },
    chargeAt: {
      type: DataTypes.DATE,
      allowNull: true,
      // Next billing date from Razorpay
    },
    cancelAt: {
      type: DataTypes.DATE,
      allowNull: true,
      // future cancellation scheduling
    },

    /*
    =========================================
    GRACE / RETRY SYSTEM
    =========================================
    */
    graceUntil: {
      type: DataTypes.DATE,
      allowNull: true,
      // currentEnd + retryDays (e.g. 3 days)
    },
    lastPaymentAttempt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    /*
    =========================================
    FLEXIBLE METADATA
    =========================================
    */
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
    },

    /*
    =========================================
    RELATION
    =========================================
    */
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
    },
  },
  {
    tableName: "subscriptions",
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["razorpaySubscriptionId"],
      },
      {
        fields: ["userId"],
      },
      {
        fields: ["status"],
      },
    ],
    hooks: {
      beforeSave: (subscription) => {
        // Safety: active subscription must have end date
        if (subscription.status === "active" && !subscription.currentEnd) {
          throw new Error("Active subscription must have currentEnd");
        }
      },
    },
  },
);

export default Subscription;