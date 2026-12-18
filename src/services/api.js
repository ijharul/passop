/**
 * Centralized PassOP API Client
 *
 * Keeps access tokens strictly in memory (never localStorage), sends HttpOnly
 * refresh cookies with credentials: "include", and normalizes non-JSON errors.
 */

const DEFAULT_PROD_API_URL = "https://passop-8ewz.onrender.com";
const API_BASE = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? DEFAULT_PROD_API_URL : "")
).replace(/\/+$/, "");

let accessToken = null;
let unauthorizedHandler = null;

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setAccessToken(token) {
  accessToken = typeof token === "string" && token.length > 0 ? token : null;
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === "function" ? fn : null;
}

async function request(path, { method = "GET", body, auth = false, timeoutMs = 15000 } = {}) {
  const headers = {
    Accept: "application/json, text/plain;q=0.9",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "include",
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out. Please try again.", {
        status: 408,
        code: "TIMEOUT",
      });
    }
    throw new ApiError("Network error. Please check your connection and try again.", {
      status: 0,
      code: "NETWORK_ERROR",
    });
  } finally {
    clearTimeout(timeoutId);
  }

  const contentType = res.headers.get("content-type") || "";
  let data = null;

  if (res.status !== 204) {
    if (contentType.includes("application/json")) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    } else {
      try {
        data = await res.text();
      } catch {
        data = null;
      }
    }
  }

  if (!res.ok) {
    if (res.status === 401 && auth && unauthorizedHandler) {
      unauthorizedHandler();
    }

    const message =
      (data && typeof data === "object" && (data.msg || data.message || data.error)) ||
      `Request failed (${res.status})`;

    throw new ApiError(message, {
      status: res.status,
      code: data && typeof data === "object" ? data.code || null : null,
      details: data && typeof data === "object" ? data.details || null : null,
    });
  }

  return data;
}

export const api = {
  getKdfParams(email) {
    return request("/api/v1/auth/kdf-params", {
      method: "POST",
      body: { email },
    });
  },

  signup(payload) {
    return request("/api/v1/auth/signup", {
      method: "POST",
      body: payload,
    });
  },

  login(payload) {
    return request("/api/v1/auth/login", {
      method: "POST",
      body: payload,
    });
  },

  googleLogin(credential) {
    return request("/api/v1/auth/google", {
      method: "POST",
      body: { credential },
    });
  },

  setupVaultKey(payload) {
    return request("/api/v1/auth/vault-key", {
      method: "POST",
      body: payload,
      auth: true,
    });
  },

  refreshSession() {
    return request("/api/v1/auth/refresh", {
      method: "POST",
      timeoutMs: 3500,
    });
  },

  logout() {
    return request("/api/v1/auth/logout", {
      method: "POST",
      auth: true,
    });
  },

  forgotPassword(email) {
    return request("/api/v1/auth/forgot-password", {
      method: "POST",
      body: { email },
    });
  },

  resetPassword(payload) {
    return request("/api/v1/auth/reset-password", {
      method: "POST",
      body: payload,
    });
  },

  getPasswords() {
    return request("/api/v1/passwords", {
      method: "GET",
      auth: true,
    });
  },

  createPassword(payload) {
    return request("/api/v1/passwords", {
      method: "POST",
      body: payload,
      auth: true,
    });
  },

  updatePassword(id, payload) {
    return request(`/api/v1/passwords/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: payload,
      auth: true,
    });
  },

  deletePassword(id) {
    return request(`/api/v1/passwords/${encodeURIComponent(id)}`, {
      method: "DELETE",
      auth: true,
    });
  },

  importPasswords(items) {
    return request("/api/v1/passwords/import", {
      method: "POST",
      body: { items },
      auth: true,
    });
  },

  getBreachRange(prefix) {
    return request(`/api/v1/breach/range/${encodeURIComponent(prefix)}`, {
      method: "GET",
      auth: true,
    });
  },
};
