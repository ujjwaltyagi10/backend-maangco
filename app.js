// src/app.js

import * as Sentry from "@sentry/node";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoute.js";
import subscriptionRoute from "./routes/subscriptionRoute.js";
import webhookRoutes from "./routes/webhookRoutes.js";
import progressRoute from "./routes/progressRoute.js";
import plansRoute from "./routes/plansRoute.js";
import questionsRoute from "./routes/questionsRoute.js";
import adminRoute from "./routes/adminRoute.js";
import passport from "passport";
import sequelize from "./config/database.js";
import UserProgress from "./models/UserProgress.js";
import DsaQuestion from "./models/DsaQuestion.js";
import SystemDesignQuestion from "./models/SystemDesignQuestion.js";
import FrontendQuestion from "./models/FrontendQuestion.js";
import RoadmapWeek from "./models/RoadmapWeek.js";
import RoadmapDay from "./models/RoadmapDay.js";
import PaymentEvent from "./models/PaymentEvent.js";
import { generalRateLimiter } from "./middlewares/authRateLimiter.js";
import "./config/passport.js";
import "./models/index.js";

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "production",
    tracesSampleRate: 0.2,
  });
}

const app = express();

/*
|--------------------------------------------------------------------------
| Database Initialization (lazy, cached per serverless instance)
|--------------------------------------------------------------------------
*/

const syncTable = (model) =>
  model.sync().catch((err) => {
    if (err.parent?.code !== "42P07") throw err;
  });

const _dbInit = sequelize
  .authenticate()
  .then(() => Promise.all([
    syncTable(UserProgress),
    syncTable(DsaQuestion),
    syncTable(SystemDesignQuestion),
    syncTable(FrontendQuestion),
    syncTable(RoadmapWeek),
    syncTable(RoadmapDay),
    syncTable(PaymentEvent),
  ]))
  .then(() => console.log("Database ready"))
  .catch((err) => {
    console.error("Database init failed:", err.message);
    throw err;
  });

app.use(async (req, res, next) => {
  try {
    await _dbInit;
    next();
  } catch {
    res.status(503).json({ success: false, message: "Service temporarily unavailable." });
  }
});

/*
|--------------------------------------------------------------------------
| Webhook Route (must come before express.json() to preserve raw body)
|--------------------------------------------------------------------------
*/
app.use("/api/webhook", webhookRoutes);

/*
|--------------------------------------------------------------------------
| Security Middleware
|--------------------------------------------------------------------------
*/
app.set("trust proxy", 1);
app.use(passport.initialize());
app.use(helmet());

/*
|--------------------------------------------------------------------------
| CORS
|--------------------------------------------------------------------------
*/

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow server-to-server requests (no Origin header) and listed origins
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  }),
);

/*
|--------------------------------------------------------------------------
| Body Parsers
|--------------------------------------------------------------------------
*/

app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true }));

/*
|--------------------------------------------------------------------------
| Cookie Parser
|--------------------------------------------------------------------------
*/

app.use(cookieParser());

/*
|--------------------------------------------------------------------------
| Health Check
|--------------------------------------------------------------------------
*/

app.get("/", (req, res) => {
  res.status(200).json({ success: true, message: "MAANGco API is running" });
});

app.get("/api/health", async (req, res) => {
  const dbOk = await sequelize.authenticate().then(() => true).catch(() => false);
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? "ok" : "degraded",
    db: dbOk ? "connected" : "unreachable",
    ts: new Date().toISOString(),
  });
});

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

app.use(generalRateLimiter);
app.use("/api", authRoutes);
app.use("/api/progress", progressRoute);
app.use("/api/plans", plansRoute);
app.use("/api/questions", questionsRoute);
app.use("/subscription", subscriptionRoute);
app.use("/api/admin", adminRoute);

/*
|--------------------------------------------------------------------------
| Global Error Handler
|--------------------------------------------------------------------------
*/

if (process.env.SENTRY_DSN) {
  app.use(Sentry.expressErrorHandler());
}

app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);

  const status = err.statusCode || err.status || 500;
  const isClientError = status >= 400 && status < 500;

  return res.status(status).json({
    success: false,
    message: isClientError ? (err.message || "Bad request") : "Something went wrong",
  });
});

export default app;
