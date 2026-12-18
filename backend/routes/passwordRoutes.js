const express = require("express");
const auth = require("../middleware/auth");
const {
  validateBody,
  validateParams,
  entryIdParamSchema,
  vaultEntrySchema,
  vaultEntryUpdateSchema,
  vaultImportSchema,
} = require("../middleware/validate");
const passwordController = require("../controllers/passwordController");

const router = express.Router();

router.get("/", auth, passwordController.getPasswords);
router.post(
  "/",
  auth,
  validateBody(vaultEntrySchema),
  passwordController.createPassword
);
router.post(
  "/import",
  auth,
  validateBody(vaultImportSchema),
  passwordController.importPasswords
);
router.put(
  "/:id",
  auth,
  validateParams(entryIdParamSchema),
  validateBody(vaultEntryUpdateSchema),
  passwordController.updatePassword
);
router.delete(
  "/:id",
  auth,
  validateParams(entryIdParamSchema),
  passwordController.deletePassword
);

module.exports = router;
