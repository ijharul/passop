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
    return normalizedFrontend
      ? [normalizedFrontend]
      : ["https://passop-flame.vercel.app"];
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
  const BREVO_API_KEY = (process.env.BREVO_API_KEY || "").trim();
  const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
  const MAIL_FROM = (process.env.MAIL_FROM || "").trim();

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
    BREVO_API_KEY,
    RESEND_API_KEY,
    MAIL_FROM,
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

  if (env.JWT_SECRET.length < 32 && env.NODE_ENV !== "test") {
    console.warn(
      "[env] Security warning: JWT_SECRET is shorter than 32 characters; rotate it to a 32+ character secret in your hosting dashboard."
    );
  }

  if (!VALID_SAMESITE_VALUES.has(env.COOKIE_SAMESITE)) {
    throw new Error('COOKIE_SAMESITE must be one of "lax", "strict", or "none"');
  }

  if (env.NODE_ENV !== "test") {
    const hasBrevo = Boolean(env.BREVO_API_KEY);
    const hasBrevoSender = Boolean(env.MAIL_FROM || env.GMAIL_USER);
    const hasResend = Boolean(env.RESEND_API_KEY);
    const hasGmailSmtp = Boolean(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);

    if (hasBrevo && !hasBrevoSender) {
      console.warn(
        "[env] Warning: BREVO_API_KEY is set, but MAIL_FROM (or GMAIL_USER) is empty; password reset emails will fail until a verified sender address is configured."
      );
    } else if (!hasBrevo && !hasResend && !hasGmailSmtp) {
      console.warn(
        "[env] Warning: No email provider configured (set BREVO_API_KEY + MAIL_FROM, RESEND_API_KEY, or GMAIL_USER + GMAIL_APP_PASSWORD). Password reset requests will return 503."
      );
    } else if (env.IS_PROD && !hasBrevo && !hasResend && hasGmailSmtp) {
      console.warn(
        "[env] Warning: Using Gmail SMTP in production. Hosting free tiers (including Render Free) block outbound SMTP ports 25/465/587; prefer BREVO_API_KEY or RESEND_API_KEY (HTTPS port 443)."
      );
    }
  }

  return env;
};

module.exports = {
  getEnv,
  validateEnv,
};
