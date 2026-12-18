const express = require("express");
const auth = require("../middleware/auth");
const { breachLimiter } = require("../middleware/rateLimiter");
const {
  validateParams,
  breachRangeParamSchema,
} = require("../middleware/validate");
const breachController = require("../controllers/breachController");

const router = express.Router();

router.get(
  "/range/:prefix",
  auth,
  breachLimiter,
  validateParams(breachRangeParamSchema),
  breachController.getBreachRange
);

module.exports = router;
