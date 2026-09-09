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
import careerRoute from "./routes/careerRoute.js";
import discountRoute from "./routes/discountRoute.js";
import passport from "passport";
import sequelize from "./config/database.js";
import { DataTypes } from "sequelize";
import UserProgress from "./models/UserProgress.js";
import DsaQuestion from "./models/DsaQuestion.js";
import SystemDesignQuestion from "./models/SystemDesignQuestion.js";
import FrontendQuestion from "./models/FrontendQuestion.js";
import RoadmapWeek from "./models/RoadmapWeek.js";
import RoadmapDay from "./models/RoadmapDay.js";
import PaymentEvent from "./models/PaymentEvent.js";
import CareerRole from "./models/CareerRole.js";
import JobApplication from "./models/JobApplication.js";
import Coupon from "./models/Coupon.js";
import CouponRedemption from "./models/CouponRedemption.js";
import UserDiscount from "./models/UserDiscount.js";
import Campaign from "./models/Campaign.js";
import RazorpayPlanCache from "./models/RazorpayPlanCache.js";
import { ensureColumns } from "./utils/dbSchema.js";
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

// Exported so server.js can await the exact same init instead of running its
// own separate sync — running both concurrently races to add the same columns.
export const dbReady = sequelize
  .authenticate()
  .then(() => Promise.all([
    syncTable(UserProgress),
    syncTable(DsaQuestion),
    syncTable(SystemDesignQuestion),
    syncTable(FrontendQuestion),
    syncTable(RoadmapWeek),
    syncTable(RoadmapDay),
    syncTable(PaymentEvent),
    syncTable(CareerRole),
    syncTable(Coupon),
    syncTable(UserDiscount),
    syncTable(Campaign),
    syncTable(RazorpayPlanCache),
  ]))
  // JobApplication references career_roles, CouponRedemption references coupons —
  // sync these only after their parent tables exist, not concurrently with them.
  .then(() => Promise.all([
    syncTable(JobApplication),
    syncTable(CouponRedemption),
  ]))
  .then(() => ensureColumns(sequelize, "payment_events", {
    discount_source: { type: DataTypes.STRING(20), allowNull: true },
    discount_value: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    coupon_code: { type: DataTypes.STRING(50), allowNull: true },
  }))
  .then(() => console.log("Database ready"))
  .catch((err) => {
    console.error("Database init failed:", err.message);
    throw err;
  });

app.use(async (req, res, next) => {
  try {
    await dbReady;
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

app.use(
  cors({
    origin: [
      "https://maangco.vercel.app",
      "https://maangco.com",
      "https://www.maangco.com",
      "http://localhost:5173",
      "http://localhost:5174",
      "http://localhost:3000",
    ],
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
app.use("/api/careers", careerRoute);
app.use("/api", discountRoute);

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
