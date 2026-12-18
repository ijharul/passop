const passwordService = require("../services/passwordService");

const getPasswords = async (req, res, next) => {
  try {
    const result = await passwordService.getAllPasswords(req.user.id);
    res.set("Cache-Control", "no-store, private");
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const createPassword = async (req, res, next) => {
  try {
    const result = await passwordService.createPassword(req.user.id, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

const updatePassword = async (req, res, next) => {
  try {
    const result = await passwordService.updatePassword(
      req.user.id,
      req.params.id,
      req.body
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const deletePassword = async (req, res, next) => {
  try {
    const result = await passwordService.deletePassword(
      req.user.id,
      req.params.id
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const importPasswords = async (req, res, next) => {
  try {
    const result = await passwordService.importPasswords(
      req.user.id,
      req.body.items
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPasswords,
  createPassword,
  updatePassword,
  deletePassword,
  importPasswords,
};
