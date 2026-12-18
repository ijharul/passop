const jwt = require("jsonwebtoken");
const { getEnv } = require("../config/env");
const { connectDB, findUserById } = require("../config/db");
const AppError = require("../utils/AppError");

const auth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
      return next(
        new AppError(401, "AUTH_REQUIRED", "Authentication required")
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(
        new AppError(401, "AUTH_REQUIRED", "Authentication required")
      );
    }

    const { JWT_SECRET } = getEnv();
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    } catch (err) {
      if (err && err.name === "TokenExpiredError") {
        return next(
          new AppError(401, "TOKEN_EXPIRED", "Access token has expired")
        );
      }
      return next(new AppError(401, "INVALID_TOKEN", "Invalid access token"));
    }

    if (
      !decoded ||
      typeof decoded !== "object" ||
      decoded.type !== "access" ||
      typeof decoded.sub !== "string" ||
      !decoded.sub ||
      typeof decoded.tokenVersion !== "number"
    ) {
      return next(new AppError(401, "INVALID_TOKEN", "Invalid access token"));
    }

    const db = await connectDB();
    const user = await findUserById(db.collection("users"), decoded.sub);

    if (!user || user.tokenVersion !== decoded.tokenVersion) {
      return next(
        new AppError(
          401,
          "TOKEN_REVOKED",
          "Session is no longer valid. Please sign in again."
        )
      );
    }

    res.set("Cache-Control", "no-store, private");
    res.set("Pragma", "no-cache");

    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      provider: user.provider,
      tokenVersion: user.tokenVersion,
    };

    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = auth;
