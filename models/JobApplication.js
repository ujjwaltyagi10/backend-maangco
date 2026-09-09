import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

// A submitted application against a CareerRole. The resume itself lives in
// Supabase Storage (private bucket) — `resumePath` is the storage object
// path, not a public URL; viewing it requires generating a short-lived
// signed URL (see utils/supabaseStorage.js).
const JobApplication = sequelize.define(
  "JobApplication",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    careerRoleId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "career_roles", key: "id" },
      onDelete: "CASCADE",
    },

    fullName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    linkedinUrl: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    coverNote: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    resumePath: {
      type: DataTypes.STRING,
      allowNull: false,
      // Supabase Storage object path, e.g. "resumes/<uuid>.pdf"
    },
    resumeFileName: {
      type: DataTypes.STRING,
      allowNull: true,
      // original filename, for display
    },
    resumeSizeBytes: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM("new", "reviewed", "shortlisted", "rejected", "hired"),
      defaultValue: "new",
    },
  },
  {
    tableName: "job_applications",
    timestamps: true,
    indexes: [
      { fields: ["careerRoleId"] },
      { fields: ["status"] },
      { fields: ["email"] },
    ],
  },
);

export default JobApplication;
