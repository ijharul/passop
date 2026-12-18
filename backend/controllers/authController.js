const authService = require("../services/authService");

const REFRESH_COOKIE_NAME = "passop_refresh";

const kdfParams = async (req, res, next) => {
  try {
    const result = await authService.getKdfParams(req.body.email);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const signup = async (req, res, next) => {
  try {
    const result = await authService.signup(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { accessToken, refreshToken, user } = await authService.login(
      req.body
    );
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      authService.getRefreshCookieOptions()
    );
    res.set("Cache-Control", "no-store, private");
    res.status(200).json({ accessToken, user });
  } catch (err) {
    next(err);
  }
};

const googleLogin = async (req, res, next) => {
  try {
    const { accessToken, refreshToken, user } = await authService.googleLogin(
      req.body.credential
    );
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      authService.getRefreshCookieOptions()
    );
    res.set("Cache-Control", "no-store, private");
    res.status(200).json({ accessToken, user });
  } catch (err) {
    next(err);
  }
};

const setupVaultKey = async (req, res, next) => {
  try {
    const result = await authService.setupVaultKey(req.user.id, req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const refresh = async (req, res, next) => {
  try {
    const refreshToken = req.cookies
      ? req.cookies[REFRESH_COOKIE_NAME]
      : undefined;
    const { accessToken, user } = await authService.refresh(refreshToken);
    res.set("Cache-Control", "no-store, private");
    res.status(200).json({ accessToken, user });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const accessToken =
      typeof authHeader === "string" && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : undefined;
    const refreshToken = req.cookies
      ? req.cookies[REFRESH_COOKIE_NAME]
      : undefined;

    const result = await authService.logout({ accessToken, refreshToken });
    res.clearCookie(
      REFRESH_COOKIE_NAME,
      authService.getClearRefreshCookieOptions()
    );
    res.set("Cache-Control", "no-store, private");
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const result = await authService.forgotPassword(req.body.email);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const result = await authService.resetPassword(req.body);
    res.clearCookie(
      REFRESH_COOKIE_NAME,
      authService.getClearRefreshCookieOptions()
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  kdfParams,
  signup,
  login,
  googleLogin,
  setupVaultKey,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
};
