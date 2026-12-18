const { z } = require("zod");
const AppError = require("../utils/AppError");

const formatZodIssues = (issues) =>
  issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));

const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const details = formatZodIssues(result.error.issues);
    return next(
      new AppError(
        400,
        "VALIDATION_ERROR",
        details[0]?.message || "Invalid request data",
        details
      )
    );
  }
  req.body = result.data;
  return next();
};

const validateParams = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.params);
  if (!result.success) {
    const details = formatZodIssues(result.error.issues);
    return next(
      new AppError(
        400,
        "VALIDATION_ERROR",
        details[0]?.message || "Invalid request data",
        details
      )
    );
  }
  req.params = result.data;
  return next();
};

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Invalid email address")
  .max(254);

const keyCheckSchema = z
  .object({
    ciphertext: z.string().min(16).max(4096),
    iv: z.string().min(12).max(128),
  })
  .strict();

const kdfSaltSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{32,128}$/, "Invalid KDF salt format");

const kdfIterationsSchema = z
  .number()
  .int()
  .max(2000000)
  .refine((val) => val >= (process.env.NODE_ENV === "test" ? 10000 : 100000), {
    message: "KDF iterations below minimum allowed threshold",
  });

const authHashSchema = z
  .string()
  .min(32, "Invalid authentication verifier")
  .max(256, "Invalid authentication verifier");

const entryIdParamSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/, "Invalid vault entry ID"),
  })
  .strict();

const vaultEntrySchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/, "Invalid vault entry ID"),
    encryptedPayload: z
      .string()
      .min(16)
      .max(65536)
      .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid encrypted payload encoding"),
    iv: z
      .string()
      .min(12)
      .max(64)
      .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid IV encoding"),
    version: z.literal(2),
  })
  .strict();

const vaultEntryUpdateSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{8,64}$/, "Invalid vault entry ID")
      .optional(),
    encryptedPayload: z
      .string()
      .min(16)
      .max(65536)
      .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid encrypted payload encoding"),
    iv: z
      .string()
      .min(12)
      .max(64)
      .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid IV encoding"),
    version: z.literal(2),
  })
  .strict();

const vaultImportSchema = z
  .object({
    items: z.array(vaultEntrySchema).min(1).max(500),
  })
  .strict();

const kdfParamsSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

const signupSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    email: emailSchema,
    authHash: authHashSchema,
    kdfSalt: kdfSaltSchema,
    kdfIterations: kdfIterationsSchema,
    keyCheck: keyCheckSchema,
  })
  .strict();

const loginSchema = z
  .object({
    email: emailSchema,
    authHash: authHashSchema,
  })
  .strict();

const googleLoginSchema = z
  .object({
    credential: z.string().min(20).max(4096),
  })
  .strict();

const vaultKeySchema = z
  .object({
    kdfSalt: kdfSaltSchema,
    kdfIterations: kdfIterationsSchema,
    keyCheck: keyCheckSchema,
  })
  .strict();

const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

const resetPasswordSchema = z
  .object({
    email: emailSchema,
    token: z
      .string()
      .regex(/^[a-fA-F0-9]{64}$/, "Invalid reset token format"),
    authHash: authHashSchema,
    kdfSalt: kdfSaltSchema,
    kdfIterations: kdfIterationsSchema,
    keyCheck: keyCheckSchema,
    confirmVaultWipe: z.literal(true),
  })
  .strict();

const breachRangeParamSchema = z
  .object({
    prefix: z
      .string()
      .regex(
        /^[0-9A-Fa-f]{5}$/,
        "Prefix must be exactly 5 hexadecimal characters"
      ),
  })
  .strict();

module.exports = {
  validateBody,
  validateParams,
  emailSchema,
  keyCheckSchema,
  kdfSaltSchema,
  kdfIterationsSchema,
  authHashSchema,
  entryIdParamSchema,
  vaultEntrySchema,
  vaultEntryUpdateSchema,
  vaultImportSchema,
  kdfParamsSchema,
  signupSchema,
  loginSchema,
  googleLoginSchema,
  vaultKeySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  breachRangeParamSchema,
};
