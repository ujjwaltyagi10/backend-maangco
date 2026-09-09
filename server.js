// src/server.js

import dotenv from "dotenv";
import app, { dbReady } from "./app.js";
import sequelize from "./config/database.js";

dotenv.config();

const PORT = process.env.PORT || 4000;

async function startServer() {
  try {
    /*
    |--------------------------------------------------------------------------
    | Database Connection + Schema Sync
    |--------------------------------------------------------------------------
    | app.js owns the actual sync logic (it needs to run there regardless, since
    | that's the code path Vercel uses) — server.js just waits for the same
    | promise instead of duplicating the work, which used to race against it.
    */

    await dbReady;

    console.log("Database ready");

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
