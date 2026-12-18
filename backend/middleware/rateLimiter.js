const { rateLimit } = require("express-rate-limit");

const shouldSkip = (req) => Boolean(req.app && req.app.get("disableRateLimit"));

const createApiLimiter = (overrides = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: true,
    legacyHeaders: false,
    skip: shouldSkip,
    message: {
      msg: "Too many requests, please try again later",
      code: "RATE_LIMITED",
    },
    ...overrides,
  });

const createAuthLimiter = (overrides = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: shouldSkip,
    message: {
      msg: "Too many authentication attempts, please try again later",
      code: "RATE_LIMITED",
    },
    ...overrides,
  });

const createBreachLimiter = (overrides = {}) =>
  rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    skip: shouldSkip,
    message: {
      msg: "Too many breach check requests, please try again shortly",
      code: "RATE_LIMITED",
    },
    ...overrides,
  });

const apiLimiter = createApiLimiter();
const authLimiter = createAuthLimiter();
const breachLimiter = createBreachLimiter();

module.exports = {
  createApiLimiter,
  createAuthLimiter,
  createBreachLimiter,
  apiLimiter,
  authLimiter,
  breachLimiter,
};
