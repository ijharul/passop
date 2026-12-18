const AppError = require("../utils/AppError");

const HASH_PREFIX_REGEX = /^[0-9A-Fa-f]{5}$/;
const HIBP_TIMEOUT_MS = 8000;

let customFetchImpl = null;

const setFetchImpl = (fn) => {
  customFetchImpl = typeof fn === "function" ? fn : null;
};

const fetchBreachRange = async (prefix) => {
  if (typeof prefix !== "string" || !HASH_PREFIX_REGEX.test(prefix)) {
    throw new AppError(
      400,
      "INVALID_HASH_PREFIX",
      "Prefix must be a 5-character hexadecimal SHA-1 hash prefix"
    );
  }

  const normalizedPrefix = prefix.toUpperCase();
  const fetchFn = customFetchImpl || globalThis.fetch;

  let response;
  try {
    response = await fetchFn(
      `https://api.pwnedpasswords.com/range/${normalizedPrefix}`,
      {
        method: "GET",
        headers: {
          "Add-Padding": "true",
          "User-Agent": "VaultX-ZeroKnowledge-Vault",
        },
        signal: AbortSignal.timeout(HIBP_TIMEOUT_MS),
      }
    );
  } catch {
    throw new AppError(
      502,
      "BREACH_UPSTREAM_ERROR",
      "Breach verification service is currently unavailable"
    );
  }

  if (!response || !response.ok) {
    throw new AppError(
      502,
      "BREACH_UPSTREAM_ERROR",
      "Breach verification service is currently unavailable"
    );
  }

  let range;
  try {
    range = await response.text();
  } catch {
    throw new AppError(
      502,
      "BREACH_UPSTREAM_ERROR",
      "Breach verification service is currently unavailable"
    );
  }

  return { range };
};

module.exports = {
  fetchBreachRange,
  setFetchImpl,
};
