const AppError = require("../utils/AppError");

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      msg: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (
    (err instanceof SyntaxError && err.status === 400 && "body" in err) ||
    (err && err.type === "entity.parse.failed")
  ) {
    return res.status(400).json({
      msg: "Malformed JSON request body",
      code: "INVALID_JSON",
    });
  }

  if (err && (err.type === "entity.too.large" || err.status === 413)) {
    return res.status(413).json({
      msg: "Request payload too large",
      code: "PAYLOAD_TOO_LARGE",
    });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({
      msg: "Resource already exists",
      code: "DUPLICATE_RESOURCE",
    });
  }

  if (process.env.NODE_ENV !== "test") {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err?.message || err);
  }

  return res.status(500).json({
    msg: "Internal server error",
    code: "INTERNAL_ERROR",
  });
};

module.exports = errorHandler;
