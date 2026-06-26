import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const User = sequelize.define(
  "User",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    first_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    last_name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },

    password: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    provider: {
      type: DataTypes.ENUM("email", "google"),
      defaultValue: "email",
    },

    google_id: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },

    role: {
      type: DataTypes.ENUM("user", "admin"),
      defaultValue: "user",
    },

    is_email_verified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },

    email_verification_token: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    email_verification_expires: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    refresh_token_hash: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    refresh_token_expires: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    password_reset_token: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    password_reset_expires: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    otp_hash: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    otp_expires: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    otp_attempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },

    otp_last_sent_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    razorpay_customer_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },

  },
  {
    tableName: "users",
    timestamps: true,
    underscored: true,
  },
);

export default User;
