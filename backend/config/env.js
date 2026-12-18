require("dotenv").config({ quiet: true });

const VALID_SAMESITE_VALUES = new Set(["lax", "strict", "none"]);

const normalizeOrigin = (value) => {
  const normalized = String(value || "")
    .trim()
    .replace(/\/+$/, "");
  if (!normalized || normalized === "*" || normalized.includes("*")) {
    return "";
  }
  return normalized;
};

const resolveAllowedOrigins = (nodeEnv, rawAllowedOrigins, rawFrontendUrl) => {
  const normalizedFrontend = normalizeOrigin(rawFrontendUrl);

  if (rawAllowedOrigins) {
    const origins = new Set(
      rawAllowedOrigins
        .split(",")
        .map(normalizeOrigin)
        .filter(Boolean)
    );
    if (normalizedFrontend) {
      origins.add(normalizedFrontend);
    }
    return Array.from(origins);
  }

  if (nodeEnv === "production") {
    return normalizedFrontend ? [normalizedFrontend] : [];
  }

  const devOrigins = new Set([
    "http://localhost:5173",
    "http://localhost:5174",
  ]);
  if (normalizedFrontend) {
    devOrigins.add(normalizedFrontend);
  }
  return Array.from(devOrigins);
};

const getEnv = () => {
  const NODE_ENV = process.env.NODE_ENV || "development";
  const IS_PROD = NODE_ENV === "production";
  const IS_TEST = NODE_ENV === "test";

  const rawPort = process.env.PORT;
  const PORT =
    rawPort === undefined || rawPort === ""
      ? 3000
      : Number.parseInt(rawPort, 10);

  const MONGO_URI = (process.env.MONGO_URI || "").trim();
  const JWT_SECRET = process.env.JWT_SECRET || "";
  const SALT_PEPPER = process.env.SALT_PEPPER || process.env.JWT_SECRET || "";
  const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || "").trim();

  const rawFrontendUrl = (process.env.FRONTEND_URL || "").trim();
  const FRONTEND_URL = (rawFrontendUrl || "http://localhost:5173").replace(
    /\/+$/,
    ""
  );

  const rawAllowedOrigins = (process.env.ALLOWED_ORIGINS || "").trim();
  const ALLOWED_ORIGINS = resolveAllowedOrigins(
    NODE_ENV,
    rawAllowedOrigins,
    rawFrontendUrl
  );

  const COOKIE_SAMESITE = (process.env.COOKIE_SAMESITE || "lax")
    .trim()
    .toLowerCase();
  const COOKIE_SECURE = NODE_ENV === "production" || COOKIE_SAMESITE === "none";

  const GMAIL_USER = (process.env.GMAIL_USER || "").trim();
  const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || "").trim();

  return {
    NODE_ENV,
    IS_PROD,
    IS_TEST,
    PORT,
    MONGO_URI,
    JWT_SECRET,
    SALT_PEPPER,
    GOOGLE_CLIENT_ID,
    FRONTEND_URL,
    ALLOWED_ORIGINS,
    COOKIE_SAMESITE,
    COOKIE_SECURE,
    GMAIL_USER,
    GMAIL_APP_PASSWORD,
  };
};

const validateEnv = () => {
  const env = getEnv();
  const rawPort = process.env.PORT;

  if (rawPort !== undefined && rawPort !== "") {
    if (!/^\d+$/.test(rawPort) || env.PORT < 1 || env.PORT > 65535) {
      throw new Error("PORT must be an integer between 1 and 65535");
    }
  }

  if (env.NODE_ENV !== "test" && !env.MONGO_URI) {
    throw new Error("MONGO_URI environment variable is required");
  }

  if (!env.JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
  }

  if (env.JWT_SECRET.length < 32) {
    if (env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be at least 32 characters in production");
    }
    if (env.NODE_ENV !== "test") {
      console.warn(
        "[env] Warning: JWT_SECRET should be at least 32 characters"
      );
    }
  }

  if (!VALID_SAMESITE_VALUES.has(env.COOKIE_SAMESITE)) {
    throw new Error('COOKIE_SAMESITE must be one of "lax", "strict", or "none"');
  }

  return env;
};

module.exports = {
  getEnv,
  validateEnv,
};
