/**
 * VaultX Zero-Knowledge Web Crypto Engine (v2)
 *
 * 100% native Web Crypto API (PBKDF2-HMAC-SHA256 -> HKDF-SHA256 split keys -> AES-256-GCM with AAD).
 * The raw master password and vault encryption key never leave the client.
 */

export const DEFAULT_KDF_ITERATIONS = 600000;
export const VAULT_VERSION = 2;

const AUTH_INFO = "passop-auth-v1";
const VAULT_ENC_INFO = "passop-vault-enc-v1";
const KEY_CHECK_AAD = "passop:keycheck:v2";
const KEY_CHECK_MARKER = "passop-vault-key-v2";
const ENTRY_AAD_PREFIX = "passop:entry:v2:";

const SALT_BYTES = 16;
const IV_BYTES = 12;

const UPPERCASE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWERCASE_CHARS = "abcdefghijklmnopqrstuvwxyz";
const NUMBER_CHARS = "0123456789";
const SYMBOL_CHARS = "!@#$%^&*()-_=+[]{}|;:,.<>?";

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "123456",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty",
  "qwerty123",
  "admin",
  "admin123",
  "letmein",
  "welcome",
  "iloveyou",
  "abc123",
  "monkey",
  "dragon",
  "passop",
  "vaultx",
  "masterpassword",
  "changeme",
]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getCrypto() {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error("Web Crypto API is unavailable in this environment");
  }
  return globalThis.crypto;
}

function utf8(str) {
  return textEncoder.encode(str);
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex) {
  if (typeof hex !== "string" || hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error("Invalid hex string");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    for (let j = 0; j < slice.length; j += 1) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  if (typeof base64 !== "string" || base64.length === 0) {
    throw new Error("Invalid base64 string");
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * Generates a cryptographically random 128-bit salt as 32 lowercase hex characters.
 */
export function generateSalt() {
  const cryptoObj = getCrypto();
  const bytes = new Uint8Array(SALT_BYTES);
  cryptoObj.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Derives domain-separated authentication verifier (authHash) and non-extractable
 * AES-256-GCM vault encryption key (vaultKey) from the master password and per-user salt.
 *
 * @param {string} masterPassword
 * @param {string} saltHex
 * @param {number} [iterations=DEFAULT_KDF_ITERATIONS]
 * @returns {Promise<{ authHash: string, vaultKey: CryptoKey }>}
 */
export async function deriveSecrets(masterPassword, saltHex, iterations = DEFAULT_KDF_ITERATIONS) {
  if (typeof masterPassword !== "string" || masterPassword.length === 0) {
    throw new Error("Master password must be a non-empty string");
  }
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new Error("KDF iterations must be a positive integer");
  }

  const saltBytes = hexToBytes(saltHex);
  const { subtle } = getCrypto();

  const passwordBytes = utf8(masterPassword);
  const baseKey = await subtle.importKey("raw", passwordBytes, "PBKDF2", false, ["deriveBits"]);
  passwordBytes.fill(0);

  const masterBits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    256,
  );

  const hkdfKey = await subtle.importKey("raw", masterBits, "HKDF", false, [
    "deriveBits",
    "deriveKey",
  ]);
  new Uint8Array(masterBits).fill(0);

  const authBits = await subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: saltBytes,
      info: utf8(AUTH_INFO),
    },
    hkdfKey,
    256,
  );
  const authBytes = new Uint8Array(authBits);
  const authHash = bytesToBase64Url(authBytes);
  authBytes.fill(0);

  const vaultKey = await subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: saltBytes,
      info: utf8(VAULT_ENC_INFO),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );

  return { authHash, vaultKey };
}

/**
 * Encrypts a known sentinel payload with AES-256-GCM to verify the master password
 * locally during unlock without storing the password or key.
 *
 * @param {CryptoKey} vaultKey
 * @returns {Promise<{ ciphertext: string, iv: string }>}
 */
export async function createKeyCheck(vaultKey) {
  if (!vaultKey) {
    throw new Error("Vault key is required");
  }
  const cryptoObj = getCrypto();
  const iv = new Uint8Array(IV_BYTES);
  cryptoObj.getRandomValues(iv);

  const plaintext = utf8(JSON.stringify({ v: VAULT_VERSION, check: KEY_CHECK_MARKER }));
  const encrypted = await cryptoObj.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: utf8(KEY_CHECK_AAD),
    },
    vaultKey,
    plaintext,
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

/**
 * Verifies a derived vaultKey against a stored encrypted keyCheck object.
 *
 * @param {CryptoKey | null} vaultKey
 * @param {{ ciphertext?: string, iv?: string } | null} keyCheck
 * @returns {Promise<boolean>}
 */
export async function verifyKeyCheck(vaultKey, keyCheck) {
  if (!vaultKey || !keyCheck || typeof keyCheck.ciphertext !== "string" || typeof keyCheck.iv !== "string") {
    return false;
  }
  if (!keyCheck.ciphertext || !keyCheck.iv) {
    return false;
  }

  try {
    const { subtle } = getCrypto();
    const iv = base64ToBytes(keyCheck.iv);
    const ciphertext = base64ToBytes(keyCheck.ciphertext);
    const decrypted = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: utf8(KEY_CHECK_AAD),
      },
      vaultKey,
      ciphertext,
    );
    const parsed = JSON.parse(textDecoder.decode(decrypted));
    return parsed?.v === VAULT_VERSION && parsed?.check === KEY_CHECK_MARKER;
  } catch {
    return false;
  }
}

/**
 * Encrypts a complete vault entry (site, username, password, notes, category, updatedAt)
 * with AES-256-GCM and entryId-bound AAD to prevent cross-entry ciphertext swapping.
 *
 * @param {{ site?: string, username?: string, password?: string, notes?: string, category?: string, updatedAt?: string }} entryData
 * @param {CryptoKey} vaultKey
 * @param {string} entryId
 * @returns {Promise<{ encryptedPayload: string, iv: string, version: number }>}
 */
export async function encryptVaultEntry(entryData, vaultKey, entryId) {
  if (!entryData || typeof entryData !== "object") {
    throw new Error("Entry data must be an object");
  }
  if (!vaultKey) {
    throw new Error("Vault key is required");
  }
  if (typeof entryId !== "string" || entryId.trim().length === 0) {
    throw new Error("Entry ID is required for AAD binding");
  }

  const cryptoObj = getCrypto();
  const iv = new Uint8Array(IV_BYTES);
  cryptoObj.getRandomValues(iv);

  const payload = {
    site: typeof entryData.site === "string" ? entryData.site : "",
    username: typeof entryData.username === "string" ? entryData.username : "",
    password: typeof entryData.password === "string" ? entryData.password : "",
    notes: typeof entryData.notes === "string" ? entryData.notes : "",
    category:
      typeof entryData.category === "string" && entryData.category.trim().length > 0
        ? entryData.category.trim()
        : "General",
    updatedAt: entryData.updatedAt || new Date().toISOString(),
  };

  const plaintext = utf8(JSON.stringify(payload));
  const encrypted = await cryptoObj.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: utf8(`${ENTRY_AAD_PREFIX}${entryId}`),
    },
    vaultKey,
    plaintext,
  );

  return {
    encryptedPayload: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
    version: VAULT_VERSION,
  };
}

/**
 * Decrypts a vault entry encrypted with encryptVaultEntry.
 * Throws Error("DECRYPTION_FAILED") on any authentication or structural failure.
 *
 * @param {string} encryptedPayload
 * @param {string} iv
 * @param {CryptoKey} vaultKey
 * @param {string} entryId
 * @returns {Promise<{ site: string, username: string, password: string, notes: string, category: string, updatedAt: string }>}
 */
export async function decryptVaultEntry(encryptedPayload, iv, vaultKey, entryId) {
  if (
    !vaultKey ||
    typeof encryptedPayload !== "string" ||
    !encryptedPayload ||
    typeof iv !== "string" ||
    !iv ||
    typeof entryId !== "string" ||
    !entryId
  ) {
    throw new Error("DECRYPTION_FAILED");
  }

  try {
    const { subtle } = getCrypto();
    const ivBytes = base64ToBytes(iv);
    const cipherBytes = base64ToBytes(encryptedPayload);

    const decrypted = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: ivBytes,
        additionalData: utf8(`${ENTRY_AAD_PREFIX}${entryId}`),
      },
      vaultKey,
      cipherBytes,
    );

    const parsed = JSON.parse(textDecoder.decode(decrypted));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("DECRYPTION_FAILED");
    }

    return {
      site: typeof parsed.site === "string" ? parsed.site : "",
      username: typeof parsed.username === "string" ? parsed.username : "",
      password: typeof parsed.password === "string" ? parsed.password : "",
      notes: typeof parsed.notes === "string" ? parsed.notes : "",
      category: typeof parsed.category === "string" && parsed.category ? parsed.category : "General",
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    throw new Error("DECRYPTION_FAILED");
  }
}

/**
 * Unbiased CSPRNG integer in [0, max) using rejection sampling.
 */
function randomIndex(max) {
  if (!Number.isInteger(max) || max < 1 || max > 0x100000000) {
    throw new Error("Invalid random range");
  }
  if (max === 1) return 0;

  const cryptoObj = getCrypto();
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);

  while (true) {
    cryptoObj.getRandomValues(buf);
    if (buf[0] < limit) {
      return buf[0] % max;
    }
  }
}

/**
 * Generates a cryptographically strong password with zero modulo bias,
 * guaranteed inclusion of every enabled character class, and CSPRNG Fisher-Yates shuffle.
 */
export function generateStrongPassword({
  length = 20,
  uppercase = true,
  lowercase = true,
  numbers = true,
  symbols = true,
} = {}) {
  const numericLength = Number.isFinite(Number(length)) ? Math.floor(Number(length)) : 20;
  const targetLength = Math.min(64, Math.max(8, numericLength));

  const activePools = [];
  if (uppercase) activePools.push(UPPERCASE_CHARS);
  if (lowercase) activePools.push(LOWERCASE_CHARS);
  if (numbers) activePools.push(NUMBER_CHARS);
  if (symbols) activePools.push(SYMBOL_CHARS);

  if (activePools.length === 0) {
    activePools.push(LOWERCASE_CHARS, NUMBER_CHARS);
  }

  const combinedPool = activePools.join("");
  const chars = [];

  for (const pool of activePools) {
    chars.push(pool[randomIndex(pool.length)]);
  }

  while (chars.length < targetLength) {
    chars.push(combinedPool[randomIndex(combinedPool.length)]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

function hasSequentialRun(str) {
  const lower = str.toLowerCase();
  const sequences = ["abcdefghijklmnopqrstuvwxyz", "0123456789", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  for (const seq of sequences) {
    for (let i = 0; i <= seq.length - 4; i += 1) {
      const slice = seq.slice(i, i + 4);
      const rev = slice.split("").reverse().join("");
      if (lower.includes(slice) || lower.includes(rev)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Pure deterministic password strength evaluator.
 *
 * @param {string} password
 * @returns {{ score: number, label: string, entropyBits: number, feedback: string[] }}
 */
export function evaluatePasswordStrength(password) {
  if (typeof password !== "string" || password.length === 0) {
    return {
      score: 0,
      label: "Very Weak",
      entropyBits: 0,
      feedback: ["Enter a password"],
    };
  }

  const length = password.length;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);
  const classCount = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length;

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasNumber) poolSize += 10;
  if (hasSymbol) poolSize += 32;
  if (poolSize === 0) poolSize = 26;

  let effectiveEntropy = length * Math.log2(poolSize);
  const feedback = [];

  const lowerTrimmed = password.trim().toLowerCase();
  const isCommon = COMMON_PASSWORDS.has(lowerTrimmed);
  if (isCommon) {
    effectiveEntropy = Math.min(effectiveEntropy, 10);
    feedback.push("Avoid commonly used passwords");
  }

  if (length < 12) {
    feedback.push("Use at least 12 characters");
  }
  if (!hasUpper) {
    feedback.push("Add uppercase letters");
  }
  if (!hasLower) {
    feedback.push("Add lowercase letters");
  }
  if (!hasNumber) {
    feedback.push("Add numbers");
  }
  if (!hasSymbol) {
    feedback.push("Add symbols");
  }

  if (/(.)\1{2,}/.test(password)) {
    effectiveEntropy *= 0.75;
    feedback.push("Avoid repeated characters");
  }

  if (hasSequentialRun(password)) {
    effectiveEntropy *= 0.8;
    feedback.push("Avoid keyboard or alphabetical sequences");
  }

  const uniqueRatio = new Set(password).size / length;
  if (length >= 6 && uniqueRatio < 0.5) {
    effectiveEntropy *= 0.7;
  }

  const entropyBits = Math.max(0, Math.round(effectiveEntropy));

  let score;
  if (isCommon || length < 6 || entropyBits < 28) {
    score = 0;
  } else if (length < 8 || entropyBits < 45) {
    score = 1;
  } else if (entropyBits < 65) {
    score = 2;
  } else if (entropyBits < 90 || length < 12 || classCount < 3) {
    score = 3;
  } else {
    score = 4;
  }

  const labels = ["Very Weak", "Weak", "Fair", "Strong", "Very Strong"];

  return {
    score,
    label: labels[score],
    entropyBits,
    feedback: score === 4 ? [] : feedback,
  };
}
