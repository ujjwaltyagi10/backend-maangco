// src/app.js

import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoute.js";
import subscriptionRoute from "./routes/subscriptionRoute.js";
import webhookRoutes from "./routes/webhookRoutes.js";
import passport from "passport";
import "./config/passport.js";
import "./models/index.js";




const app = express();
app.use("/api/webhook", webhookRoutes); // keep it

/*
|--------------------------------------------------------------------------
| Security Middleware
|--------------------------------------------------------------------------
*/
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
      "https://lc-auth-frontend.vercel.app",
      "http://localhost:5173",
      "http://localhost:3000",
      "https://prep-doc-sigma.vercel.app",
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
|  "/" test Route
|--------------------------------------------------------------------------
*/

// app.get("/", (req, res) => {
//   return res.status(200).json({
//     success: true,
//     message: "Authentication API Running 🚀",
//   });
// });

app.get("/", (req, res) => {
  res.send(`
    <h1>Authentication API</h1>
    <p>Server is running successfully.</p>
  `);
});

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

app.use("/api", authRoutes);
app.use("/subscription", subscriptionRoute);

/*
|--------------------------------------------------------------------------
| 404 Handler
|--------------------------------------------------------------------------
*/

// app.use("*", (req, res) => {
//   return res.status(404).json({
//     success: false,
//     message: "Route not found",
//   });
// });

/*
|--------------------------------------------------------------------------
| Global Error Handler
|--------------------------------------------------------------------------
*/

app.use((err, req, res, next) => {
  console.error(err);

  return res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

export default app;
