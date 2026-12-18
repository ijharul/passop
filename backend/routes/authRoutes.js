const express = require("express");
const auth = require("../middleware/auth");
const { authLimiter } = require("../middleware/rateLimiter");
const {
  validateBody,
  kdfParamsSchema,
  signupSchema,
  loginSchema,
  googleLoginSchema,
  vaultKeySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require("../middleware/validate");
const authController = require("../controllers/authController");

const router = express.Router();

router.post(
  "/kdf-params",
  authLimiter,
  validateBody(kdfParamsSchema),
  authController.kdfParams
);
router.post(
  "/signup",
  authLimiter,
  validateBody(signupSchema),
  authController.signup
);
router.post(
  "/login",
  authLimiter,
  validateBody(loginSchema),
  authController.login
);
router.post(
  "/google",
  authLimiter,
  validateBody(googleLoginSchema),
  authController.googleLogin
);
router.post(
  "/vault-key",
  auth,
  authLimiter,
  validateBody(vaultKeySchema),
  authController.setupVaultKey
);
router.post("/refresh", authLimiter, authController.refresh);
router.post("/logout", authController.logout);
router.post(
  "/forgot-password",
  authLimiter,
  validateBody(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  "/reset-password",
  authLimiter,
  validateBody(resetPasswordSchema),
  authController.resetPassword
);

module.exports = router;
