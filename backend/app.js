const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const { getEnv } = require("./config/env");
const AppError = require("./utils/AppError");
const { apiLimiter } = require("./middleware/rateLimiter");
const errorHandler = require("./middleware/errorHandler");
const authRoutes = require("./routes/authRoutes");
const passwordRoutes = require("./routes/passwordRoutes");
const breachRoutes = require("./routes/breachRoutes");

const createApp = ({ disableRateLimit = false } = {}) => {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.set("disableRateLimit", Boolean(disableRateLimit));

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        const normalizedOrigin = origin.replace(/\/+$/, "");
        const { ALLOWED_ORIGINS } = getEnv();
        if (ALLOWED_ORIGINS.includes(normalizedOrigin)) {
          return callback(null, true);
        }
        return callback(
          new AppError(403, "CORS_NOT_ALLOWED", "Origin not allowed")
        );
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "256kb" }));

  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/v1", apiLimiter);
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/passwords", passwordRoutes);
  app.use("/api/v1/breach", breachRoutes);

  app.use((_req, _res, next) => {
    next(new AppError(404, "NOT_FOUND", "Route not found"));
  });

  app.use(errorHandler);

  return app;
};

module.exports = { createApp };
