// src/server.js

import dotenv from "dotenv";
import app from "./app.js";
import sequelize from "./config/database.js";
import UserProgress from "./models/UserProgress.js";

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

    console.log("✅ PostgreSQL Connected Successfully");
    // Only sync new tables — existing tables (users, subscriptions) are already correct.
    // Catch "already exists" (42P07) errors — Sequelize doesn't use IF NOT EXISTS for indexes.
    try {
      await UserProgress.sync();
    } catch (err) {
      if (err.parent?.code !== "42P07") throw err;
    }

    console.log("✅ Database Synced Successfully");

    /*
    |--------------------------------------------------------------------------
    | Start Server
    |--------------------------------------------------------------------------
    */

    const server = app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });

    /*
    |--------------------------------------------------------------------------
    | Graceful Shutdown
    |--------------------------------------------------------------------------
    */

    process.on("SIGINT", async () => {
      console.log("🛑 Server shutting down...");

      await sequelize.close();

      server.close(() => {
        console.log("✅ Server Closed");
        process.exit(0);
      });
    });
  } catch (error) {
    console.error("❌ Server Startup Failed");
    console.error(error);

    process.exit(1);
  }
}

startServer();
