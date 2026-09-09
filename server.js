// src/server.js

import dotenv from "dotenv";
import app from "./app.js";
import sequelize from "./config/database.js";
import UserProgress from "./models/UserProgress.js";
import CareerRole from "./models/CareerRole.js";
import JobApplication from "./models/JobApplication.js";

dotenv.config();

const PORT = process.env.PORT || 4000;

async function startServer() {
  try {
    /*
    |--------------------------------------------------------------------------
    | Database Connection
    |--------------------------------------------------------------------------
    */

    await sequelize.authenticate();

    console.log("PostgreSQL Connected Successfully");
    // Only sync new tables — existing tables (users, subscriptions) are already correct.
    // Catch "already exists" (42P07) errors — Sequelize doesn't use IF NOT EXISTS for indexes.
    try {
      await UserProgress.sync();
      await CareerRole.sync();
      await JobApplication.sync();
    } catch (err) {
      if (err.parent?.code !== "42P07") throw err;
    }

    console.log("Database Synced Successfully");

    /*
    |--------------------------------------------------------------------------
    | Start Server
    |--------------------------------------------------------------------------
    */

    const server = app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });

    /*
    |--------------------------------------------------------------------------
    | Graceful Shutdown
    |--------------------------------------------------------------------------
    */

    process.on("SIGINT", async () => {
      console.log("Server shutting down...");

      await sequelize.close();

      server.close(() => {
        console.log("Server closed");
        process.exit(0);
      });
    });
  } catch (error) {
    console.error("Server startup failed");
    console.error(error);

    process.exit(1);
  }
}

startServer();
