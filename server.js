// src/server.js

import dotenv from "dotenv";
import app from "./app.js";
import sequelize from "./config/database.js";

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
    await sequelize.sync({ alter: true });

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
