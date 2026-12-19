const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const { OAuth2Client } = require("google-auth-library");
const { connectDB, findUserById } = require("../config/db");
const { getEnv } = require("../config/env");
const AppError = require("../utils/AppError");
const {
  hashAuthVerifier,
  compareAuthVerifier,
  compareDummyAuthVerifier,
  generateResetToken,
  hashToken,
  deriveFakeSalt,
} = require("../utils/cryptoUtils");

const DEFAULT_KDF_ITERATIONS = 600000;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const RESET_COOLDOWN_MS = 2 * 60 * 1000;
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAIL_TIMEOUT_MS = 10000;
const GENERIC_FORGOT_PASSWORD_MSG =
  "If an account exists for that email, a password reset link has been sent.";
const DEFAULT_MAIL_FROM_NAME = "VaultX";
const DEFAULT_RESEND_FROM = "VaultX <onboarding@resend.dev>";
const SIMPLE_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

let customGoogleVerifier = null;
let customMailSender = null;
let customMailFetchImpl = null;

const setGoogleVerifier = (fn) => {
  customGoogleVerifier = typeof fn === "function" ? fn : null;
};

const setMailSender = (fn) => {
  customMailSender = typeof fn === "function" ? fn : null;
};

const setMailFetchImpl = (fn) => {
  customMailFetchImpl = typeof fn === "function" ? fn : null;
};

const defaultVerifyGoogleToken = async (idToken, clientId) => {
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken,
    audience: clientId,
  });
  return ticket.getPayload();
};

const parseSenderAddress = (rawSender, fallbackEmail = "") => {
  const sanitize = (str) => String(str || "").replace(/[\r\n]/g, "").trim();
  const candidate = sanitize(rawSender) || sanitize(fallbackEmail);
  if (!candidate) {
    return null;
  }

  const angleMatch = candidate.match(/^([^<]+)<([^>]+)>$/);
  if (angleMatch) {
    const name = sanitize(angleMatch[1]).replace(/^["']|["']$/g, "").trim();
    const email = sanitize(angleMatch[2]);
    if (!SIMPLE_EMAIL_REGEX.test(email)) {
      return null;
    }
    return { name: name || DEFAULT_MAIL_FROM_NAME, email };
  }

  if (!SIMPLE_EMAIL_REGEX.test(candidate)) {
    return null;
  }
  return { name: DEFAULT_MAIL_FROM_NAME, email: candidate };
};

const getMailTransportConfig = (env = getEnv()) => {
  const { BREVO_API_KEY, RESEND_API_KEY, MAIL_FROM, GMAIL_USER, GMAIL_APP_PASSWORD } =
    env;

  if (BREVO_API_KEY) {
    const sender = parseSenderAddress(MAIL_FROM, GMAIL_USER);
    if (!sender) {
      return { mode: "unconfigured", reason: "MISSING_BREVO_SENDER" };
    }
    return { mode: "brevo", apiKey: BREVO_API_KEY, sender };
  }

  if (RESEND_API_KEY) {
    const sender = parseSenderAddress(MAIL_FROM, DEFAULT_RESEND_FROM);
    if (!sender) {
      return { mode: "unconfigured", reason: "INVALID_RESEND_SENDER" };
    }
    return { mode: "resend", apiKey: RESEND_API_KEY, sender };
  }

  if (GMAIL_USER && GMAIL_APP_PASSWORD) {
    const sender = parseSenderAddress(GMAIL_USER);
    if (!sender) {
      return { mode: "unconfigured", reason: "INVALID_GMAIL_USER" };
    }
    return {
      mode: "smtp",
      user: GMAIL_USER,
      pass: GMAIL_APP_PASSWORD,
      sender,
    };
  }

  return { mode: "unconfigured", reason: "NO_TRANSPORT" };
};

const readTruncatedBody = async (response) => {
  try {
    const text = await response.text();
    return text.replace(/\s+/g, " ").trim().slice(0, 300);
  } catch {
    return "";
  }
};

const sendViaBrevo = async (config, mailOptions) => {
  const fetchFn = customMailFetchImpl || globalThis.fetch;
  const response = await fetchFn("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": config.apiKey,
    },
    body: JSON.stringify({
      sender: { name: config.sender.name, email: config.sender.email },
      to: [{ email: mailOptions.to }],
      subject: mailOptions.subject,
      htmlContent: mailOptions.html,
      textContent: mailOptions.text,
    }),
    signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
  });

  if (!response || !response.ok) {
    const status = response ? response.status : 0;
    const body = response ? await readTruncatedBody(response) : "";
    const err = new Error(
      `Brevo API error (${status})${body ? `: ${body}` : ""}`
    );
    err.status = status;
    throw err;
  }

  return response;
};

const sendViaResend = async (config, mailOptions) => {
  const fetchFn = customMailFetchImpl || globalThis.fetch;
  const fromHeader = `${config.sender.name} <${config.sender.email}>`;
  const response = await fetchFn("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromHeader,
      to: [mailOptions.to],
      subject: mailOptions.subject,
      html: mailOptions.html,
      text: mailOptions.text,
    }),
    signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
  });

  if (!response || !response.ok) {
    const status = response ? response.status : 0;
    const body = response ? await readTruncatedBody(response) : "";
    const err = new Error(
      `Resend API error (${status})${body ? `: ${body}` : ""}`
    );
    err.status = status;
    throw err;
  }

  return response;
};

const defaultSendMail = async (mailOptions, config = getMailTransportConfig()) => {
  if (config.mode === "brevo") {
    return sendViaBrevo(config, mailOptions);
  }

  if (config.mode === "resend") {
    return sendViaResend(config, mailOptions);
  }

  if (config.mode === "smtp") {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: config.user,
        pass: config.pass,
      },
      connectionTimeout: MAIL_TIMEOUT_MS,
      greetingTimeout: MAIL_TIMEOUT_MS,
      socketTimeout: MAIL_TIMEOUT_MS,
    });

    return transporter.sendMail({
      ...mailOptions,
      from: mailOptions.from || `"${config.sender.name}" <${config.sender.email}>`,
    });
  }

  throw new Error(`Email transport is not configured (${config.reason})`);
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const serializeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  provider: user.provider,
  hasVaultKey: Boolean(user.hasVaultKey),
  kdfSalt: user.kdfSalt || null,
  kdfIterations: user.kdfIterations || null,
  keyCheck: user.keyCheck || null,
});

const getRefreshCookieOptions = () => {
  const { COOKIE_SECURE, COOKIE_SAMESITE } = getEnv();
  return {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAMESITE,
    path: "/api/v1/auth",
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  };
};

const getClearRefreshCookieOptions = () => {
  const { COOKIE_SECURE, COOKIE_SAMESITE } = getEnv();
  return {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAMESITE,
    path: "/api/v1/auth",
  };
};

const signAccessToken = (user) => {
  const { JWT_SECRET } = getEnv();
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      tokenVersion: user.tokenVersion,
      type: "access",
    },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: "15m" }
  );
};

const signRefreshToken = (user) => {
  const { JWT_SECRET } = getEnv();
  return jwt.sign(
    {
      sub: String(user._id),
      tokenVersion: user.tokenVersion,
      type: "refresh",
    },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: "7d" }
  );
};

const getKdfParams = async (email) => {
  const { SALT_PEPPER } = getEnv();
  const normalizedEmail = String(email).trim().toLowerCase();
  const db = await connectDB();
  const users = db.collection("users");

  const user = await users.findOne(
    { email: normalizedEmail },
    { projection: { kdfSalt: 1, kdfIterations: 1 } }
  );

  if (user && user.kdfSalt && user.kdfIterations) {
    return {
      kdfSalt: user.kdfSalt,
      kdfIterations: user.kdfIterations,
    };
  }

  return {
    kdfSalt: deriveFakeSalt(normalizedEmail, SALT_PEPPER),
    kdfIterations: DEFAULT_KDF_ITERATIONS,
  };
};

const signup = async ({
  name,
  email,
  authHash,
  kdfSalt,
  kdfIterations,
  keyCheck,
}) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedName = String(name).trim();
  const db = await connectDB();
  const users = db.collection("users");

  const existingUser = await users.findOne(
    { email: normalizedEmail },
    { projection: { _id: 1, provider: 1 } }
  );
  if (existingUser) {
    const message =
      existingUser.provider === "google"
        ? "This email is already registered with Google Sign-In. Please use Continue with Google."
        : "An account with this email already exists";
    throw new AppError(409, "EMAIL_EXISTS", message);
  }

  const passwordHash = await hashAuthVerifier(authHash);
  const now = new Date();

  try {
    await users.insertOne({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      provider: "local",
      hasVaultKey: true,
      kdfSalt,
      kdfIterations,
      keyCheck,
      tokenVersion: 0,
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        409,
        "EMAIL_EXISTS",
        "An account with this email already exists"
      );
    }
    throw err;
  }

  return { msg: "Account created successfully" };
};

const login = async ({ email, authHash }) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const db = await connectDB();
  const users = db.collection("users");

  const user = await users.findOne({ email: normalizedEmail });
  if (!user || user.provider !== "local" || !user.passwordHash) {
    await compareDummyAuthVerifier(authHash);
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or master password"
    );
  }

  const isMatch = await compareAuthVerifier(authHash, user.passwordHash);
  if (!isMatch) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or master password"
    );
  }

  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
    user: serializeUser(user),
  };
};

const googleLogin = async (credential, options = {}) => {
  const { GOOGLE_CLIENT_ID } = getEnv();
  if (!GOOGLE_CLIENT_ID) {
    throw new AppError(
      503,
      "GOOGLE_AUTH_DISABLED",
      "Google Sign-In is not configured on this server"
    );
  }

  const verifyGoogleToken =
    options.verifyGoogleToken || customGoogleVerifier || defaultVerifyGoogleToken;

  let payload;
  try {
    payload = await verifyGoogleToken(credential, GOOGLE_CLIENT_ID);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, "GOOGLE_AUTH_FAILED", "Google authentication failed");
  }

  if (
    !payload ||
    typeof payload.email !== "string" ||
    payload.email_verified !== true
  ) {
    throw new AppError(
      401,
      "GOOGLE_EMAIL_UNVERIFIED",
      "Google account email is not verified"
    );
  }

  const email = payload.email.trim().toLowerCase();
  if (!email) {
    throw new AppError(
      401,
      "GOOGLE_EMAIL_UNVERIFIED",
      "Google account email is not verified"
    );
  }

  const db = await connectDB();
  const users = db.collection("users");

  let user = await users.findOne({ email });
  if (user && user.provider === "local") {
    throw new AppError(
      409,
      "ACCOUNT_EXISTS_LOCAL",
      "An account with this email already exists. Please sign in with your email and master password."
    );
  }

  if (!user) {
    const now = new Date();
    const fallbackName = email.split("@")[0].slice(0, 100);
    const derivedName = (payload.name || fallbackName).trim().slice(0, 100);
    const newUserDoc = {
      name: derivedName || fallbackName,
      email,
      provider: "google",
      googleId: payload.sub || null,
      hasVaultKey: false,
      kdfSalt: null,
      kdfIterations: null,
      keyCheck: null,
      tokenVersion: 0,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const insertResult = await users.insertOne(newUserDoc);
      user = { ...newUserDoc, _id: insertResult.insertedId };
    } catch (err) {
      if (err && err.code === 11000) {
        user = await users.findOne({ email });
        if (!user) {
          throw err;
        }
        if (user.provider === "local") {
          throw new AppError(
            409,
            "ACCOUNT_EXISTS_LOCAL",
            "An account with this email already exists. Please sign in with your email and master password."
          );
        }
      } else {
        throw err;
      }
    }
  }

  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
    user: serializeUser(user),
  };
};

const setupVaultKey = async (userId, { kdfSalt, kdfIterations, keyCheck }) => {
  const db = await connectDB();
  const users = db.collection("users");

  const user = await findUserById(users, userId);
  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User account not found");
  }

  if (user.hasVaultKey) {
    throw new AppError(
      409,
      "VAULT_KEY_EXISTS",
      "Vault encryption key is already configured"
    );
  }

  const updated = await users.findOneAndUpdate(
    { _id: user._id, hasVaultKey: { $ne: true } },
    {
      $set: {
        hasVaultKey: true,
        kdfSalt,
        kdfIterations,
        keyCheck,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(
      409,
      "VAULT_KEY_EXISTS",
      "Vault encryption key is already configured"
    );
  }

  return {
    msg: "Vault encryption key configured",
    user: serializeUser(updated),
  };
};

const refresh = async (refreshToken) => {
  if (!refreshToken || typeof refreshToken !== "string") {
    throw new AppError(
      401,
      "INVALID_REFRESH_TOKEN",
      "Refresh token is missing or invalid"
    );
  }

  const { JWT_SECRET } = getEnv();
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    throw new AppError(
      401,
      "INVALID_REFRESH_TOKEN",
      "Invalid or expired refresh token"
    );
  }

  if (
    !decoded ||
    decoded.type !== "refresh" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.tokenVersion !== "number"
  ) {
    throw new AppError(
      401,
      "INVALID_REFRESH_TOKEN",
      "Invalid or expired refresh token"
    );
  }

  const db = await connectDB();
  const users = db.collection("users");
  const user = await findUserById(users, decoded.sub);

  if (!user || user.tokenVersion !== decoded.tokenVersion) {
    throw new AppError(
      401,
      "INVALID_REFRESH_TOKEN",
      "Session has expired or been revoked"
    );
  }

  return {
    accessToken: signAccessToken(user),
    user: serializeUser(user),
  };
};

const logout = async ({ accessToken, refreshToken } = {}) => {
  const { JWT_SECRET } = getEnv();

  const extractVerifiedUserId = (token, expectedType) => {
    if (!token || typeof token !== "string") {
      return null;
    }
    try {
      const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
      if (
        decoded &&
        decoded.type === expectedType &&
        typeof decoded.sub === "string"
      ) {
        return decoded.sub;
      }
    } catch {
      return null;
    }
    return null;
  };

  const userId =
    extractVerifiedUserId(accessToken, "access") ||
    extractVerifiedUserId(refreshToken, "refresh");

  if (userId) {
    try {
      const db = await connectDB();
      const users = db.collection("users");
      const user = await findUserById(users, userId);
      if (user) {
        await users.updateOne(
          { _id: user._id },
          {
            $inc: { tokenVersion: 1 },
            $set: { updatedAt: new Date() },
          }
        );
      }
    } catch {
      // Best-effort revocation; caller still clears the refresh cookie.
    }
  }

  return { msg: "Signed out successfully" };
};

const forgotPassword = async (email, options = {}) => {
  const env = getEnv();
  const hasInjectedSender = Boolean(options.sendMail || customMailSender);
  const transportConfig = hasInjectedSender
    ? { mode: "custom", sender: parseSenderAddress(env.MAIL_FROM, env.GMAIL_USER) }
    : getMailTransportConfig(env);

  if (!hasInjectedSender && transportConfig.mode === "unconfigured") {
    const message =
      transportConfig.reason === "MISSING_BREVO_SENDER"
        ? "Password reset email sender address is not configured on this server."
        : "Password reset email is not configured on this server. Please contact the administrator.";
    throw new AppError(503, "EMAIL_NOT_CONFIGURED", message);
  }

  const { FRONTEND_URL, NODE_ENV } = env;
  const normalizedEmail = String(email).trim().toLowerCase();
  const db = await connectDB();
  const users = db.collection("users");

  const user = await users.findOne({ email: normalizedEmail });
  if (!user || user.provider !== "local") {
    if (NODE_ENV !== "test") {
      console.info("[forgot-password] skipped:", {
        reason: user ? "non_local_provider" : "not_found",
        ...(user ? { provider: user.provider || "missing" } : {}),
      });
    }
    return { msg: GENERIC_FORGOT_PASSWORD_MSG };
  }

  const now = new Date();
  if (
    user.resetRequestedAt &&
    now.getTime() - new Date(user.resetRequestedAt).getTime() < RESET_COOLDOWN_MS
  ) {
    if (NODE_ENV !== "test") {
      console.info("[forgot-password] skipped:", { reason: "cooldown" });
    }
    return { msg: GENERIC_FORGOT_PASSWORD_MSG };
  }

  const rawToken = generateResetToken();
  const tokenHash = hashToken(rawToken);
  const resetExpires = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

  await users.updateOne(
    { _id: user._id },
    {
      $set: {
        resetTokenHash: tokenHash,
        resetExpires,
        resetRequestedAt: now,
        updatedAt: now,
      },
    }
  );

  const frontendBase = String(FRONTEND_URL || "").replace(/\/+$/, "");
  const resetUrl = `${frontendBase}/reset-password?token=${encodeURIComponent(
    rawToken
  )}&email=${encodeURIComponent(normalizedEmail)}`;

  const greetingName = user.name || "there";
  const safeName = escapeHtml(greetingName);
  const safeResetUrl = escapeHtml(resetUrl);

  const fromSender = transportConfig.sender;
  const mailOptions = {
    ...(fromSender
      ? { from: `"${fromSender.name}" <${fromSender.email}>` }
      : {}),
    to: normalizedEmail,
    subject: "Reset your VaultX master password",
    text: [
      `Hi ${greetingName},`,
      "",
      "We received a request to reset your VaultX master password.",
      "Use the link below within 15 minutes to choose a new master password:",
      resetUrl,
      "",
      "Important: Because VaultX uses zero-knowledge encryption, we cannot recover or decrypt your existing vault without your current master password. Completing this reset will re-initialize your vault and delete previously encrypted entries.",
      "",
      "If you did not request a password reset, you can safely ignore this email and your vault will remain unchanged.",
    ].join("\n"),
    html: [
      '<div style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f1c24; background-color: #ffffff; border: 1px solid #d9e2e8; border-radius: 10px;">',
      '  <h2 style="margin: 0 0 16px; color: #0f1c24; font-size: 20px;">VaultX Master Password Reset</h2>',
      `  <p style="margin: 0 0 12px; line-height: 1.6; color: #0f1c24;">Hi ${safeName},</p>`,
      '  <p style="margin: 0 0 20px; line-height: 1.6; color: #475a66;">We received a request to reset your VaultX master password. Click the button below to set a new master password. This link expires in <strong>15 minutes</strong>.</p>',
      '  <div style="margin: 24px 0; text-align: center;">',
      `    <a href="${safeResetUrl}" style="display: inline-block; background-color: #0e6b7b; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 8px;">Reset Master Password</a>`,
      "  </div>",
      '  <p style="margin: 0 0 12px; font-size: 13px; line-height: 1.6; color: #475a66; background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px;"><strong>Zero-knowledge notice:</strong> VaultX never stores your master password and cannot decrypt your existing vault. Completing a master password reset will re-initialize your zero-knowledge vault and remove previously stored encrypted entries.</p>',
      '  <p style="margin: 16px 0 0; font-size: 13px; line-height: 1.5; color: #6d808c;">If you did not request this reset, you can safely ignore this email. Your account and vault will remain unchanged.</p>',
      "</div>",
    ].join("\n"),
  };

  const sendMail =
    options.sendMail ||
    customMailSender ||
    ((opts) => defaultSendMail(opts, transportConfig));

  try {
    const info = await sendMail(mailOptions);
    if (NODE_ENV !== "test") {
      console.info("[forgot-password] sent:", {
        transport: transportConfig.mode,
        ...(info && info.messageId ? { messageId: info.messageId } : {}),
        ...(info && info.status ? { status: info.status } : {}),
      });
    }
  } catch (err) {
    await users.updateOne(
      { _id: user._id, resetTokenHash: tokenHash },
      {
        $unset: {
          resetTokenHash: "",
          resetExpires: "",
          resetRequestedAt: "",
        },
      }
    );
    if (NODE_ENV !== "test") {
      console.error("Failed to send password reset email:", {
        transport: transportConfig.mode,
        message: err && err.message ? err.message : "Unknown error",
        ...(err && err.code ? { code: err.code } : {}),
        ...(err && err.responseCode ? { responseCode: err.responseCode } : {}),
        ...(err && err.status ? { status: err.status } : {}),
        ...(err && err.command ? { command: err.command } : {}),
        ...(err && err.syscall ? { syscall: err.syscall } : {}),
      });
    }
    return { msg: GENERIC_FORGOT_PASSWORD_MSG };
  }

  return { msg: GENERIC_FORGOT_PASSWORD_MSG };
};

const resetPassword = async ({
  email,
  token,
  authHash,
  kdfSalt,
  kdfIterations,
  keyCheck,
}) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const db = await connectDB();
  const users = db.collection("users");

  const tokenHash = hashToken(token);
  const passwordHash = await hashAuthVerifier(authHash);
  const now = new Date();

  const updatedUser = await users.findOneAndUpdate(
    {
      email: normalizedEmail,
      provider: "local",
      resetTokenHash: tokenHash,
      resetExpires: { $gt: now },
    },
    {
      $set: {
        passwordHash,
        kdfSalt,
        kdfIterations,
        keyCheck,
        hasVaultKey: true,
        updatedAt: now,
      },
      $inc: { tokenVersion: 1 },
      $unset: {
        password: "",
        resetTokenHash: "",
        resetExpires: "",
        resetRequestedAt: "",
      },
    },
    { returnDocument: "after" }
  );

  if (!updatedUser) {
    throw new AppError(
      400,
      "INVALID_RESET_TOKEN",
      "Invalid or expired reset token"
    );
  }

  await db
    .collection("passwords")
    .deleteMany({ userId: String(updatedUser._id) });

  return {
    msg: "Password reset successful. Your vault has been re-initialized.",
  };
};

module.exports = {
  DEFAULT_KDF_ITERATIONS,
  RESET_TOKEN_TTL_MS,
  RESET_COOLDOWN_MS,
  setGoogleVerifier,
  setMailSender,
  setMailFetchImpl,
  getMailTransportConfig,
  serializeUser,
  getRefreshCookieOptions,
  getClearRefreshCookieOptions,
  getKdfParams,
  signup,
  login,
  googleLogin,
  setupVaultKey,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
};
