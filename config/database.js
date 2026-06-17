import { Sequelize } from "sequelize";
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const ssl = process.env.DB_SSL === "true"
  ? { require: true, rejectUnauthorized: false }
  : false;

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASS,
  {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 6543,
    dialect: "postgres",
    dialectModule: pg,
    logging: false,
    dialectOptions: ssl ? { ssl } : {},
  },
);

export default sequelize;
