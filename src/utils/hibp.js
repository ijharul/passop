/**
 * VaultX Client-Side Have I Been Pwned (HIBP) k-Anonymity Client
 *
 * Computes SHA-1 locally and transmits ONLY the first 5 hex characters (prefix).
 * The plaintext password and remaining 35-character suffix never leave the browser.
 */

const HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range/";
const DIRECT_TIMEOUT_MS = 8000;
const textEncoder = new TextEncoder();

/**
 * Computes uppercase 40-character SHA-1 hex digest using native Web Crypto API.
 *
 * @param {string} input
 * @returns {Promise<string>}
 */
export async function sha1Hex(input) {
  if (typeof input !== "string") {
    throw new Error("Input must be a string");
  }
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error("Web Crypto API is unavailable in this environment");
  }

  const digest = await globalThis.crypto.subtle.digest("SHA-1", textEncoder.encode(input));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex.toUpperCase();
}

/**
 * Parses an HIBP k-Anonymity range response text for an exact 35-char suffix match.
 * Properly ignores ":0" padded entries returned when Add-Padding: true is sent.
 *
 * @param {string} rangeText
 * @param {string} suffix
 * @returns {number}
 */
export function parseHibpRangeResponse(rangeText, suffix) {
  if (typeof rangeText !== "string" || typeof suffix !== "string") {
    return 0;
  }
  const target = suffix.trim().toUpperCase();
  if (!target) {
    return 0;
  }

  const lines = rangeText.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const sepIdx = trimmed.indexOf(":");
    if (sepIdx === -1) continue;

    const lineSuffix = trimmed.slice(0, sepIdx).trim().toUpperCase();
    if (lineSuffix !== target) continue;

    const count = Number.parseInt(trimmed.slice(sepIdx + 1).trim(), 10);
    return Number.isFinite(count) && count > 0 ? count : 0;
  }

  return 0;
}

function extractRangeText(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    if (typeof value.rangeText === "string") return value.rangeText;
    if (typeof value.range === "string") return value.range;
    if (typeof value.data === "string") return value.data;
  }
  return null;
}

/**
 * Checks whether a password appears in known breaches using k-Anonymity.
 * Never swallows errors into a false-safe result; throws if both direct and proxy lookup fail.
 *
 * @param {string} password
 * @param {{ fetchImpl?: typeof fetch, proxyFetcher?: (prefix: string) => Promise<string | { rangeText?: string, range?: string, data?: string }> }} [options]
 * @returns {Promise<{ breached: boolean, count: number }>}
 */
export async function checkPasswordBreach(
  password,
  { fetchImpl = globalThis.fetch, proxyFetcher } = {},
) {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("Password is required for breach check");
  }

  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  let rangeText = null;

  if (typeof fetchImpl === "function") {
    try {
      const fetchOptions = {
        method: "GET",
        headers: {
          "Add-Padding": "true",
        },
      };
      if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
        fetchOptions.signal = AbortSignal.timeout(DIRECT_TIMEOUT_MS);
      }

      const res = await fetchImpl(`${HIBP_RANGE_URL}${prefix}`, fetchOptions);
      if (res && res.ok) {
        rangeText = await res.text();
      }
    } catch {
      rangeText = null;
    }
  }

  if (rangeText === null && typeof proxyFetcher === "function") {
    try {
      const proxyResult = await proxyFetcher(prefix);
      rangeText = extractRangeText(proxyResult);
    } catch {
      rangeText = null;
    }
  }

  if (rangeText === null) {
    throw new Error("Unable to verify breach status right now");
  }

  const count = parseHibpRangeResponse(rangeText, suffix);
  return {
    breached: count > 0,
    count,
  };
}
