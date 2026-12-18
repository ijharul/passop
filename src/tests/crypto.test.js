import { describe, expect, it } from "vitest";
import {
  DEFAULT_KDF_ITERATIONS,
  VAULT_VERSION,
  createKeyCheck,
  decryptVaultEntry,
  deriveSecrets,
  encryptVaultEntry,
  evaluatePasswordStrength,
  generateSalt,
  generateStrongPassword,
  verifyKeyCheck,
} from "../utils/crypto";

const FAST_ITERATIONS = 5000;

function flipFirstBase64Byte(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  bytes[0] ^= 0xff;
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return btoa(out);
}

describe("Web Crypto Zero-Knowledge Engine", () => {
  describe("constants & generateSalt", () => {
    it("exports OWASP default KDF iterations and vault version 2", () => {
      expect(DEFAULT_KDF_ITERATIONS).toBe(600000);
      expect(VAULT_VERSION).toBe(2);
    });

    it("generates 32 lowercase hex characters with strong randomness", () => {
      const salts = new Set();
      for (let i = 0; i < 50; i += 1) {
        const salt = generateSalt();
        expect(salt).toMatch(/^[0-9a-f]{32}$/);
        salts.add(salt);
      }
      expect(salts.size).toBe(50);
    });
  });

  describe("deriveSecrets", () => {
    it("derives 43-char base64url authHash and non-extractable AES-256-GCM vaultKey with default iterations", async () => {
      const salt = generateSalt();
      const { authHash, vaultKey } = await deriveSecrets("CorrectHorseBatteryStaple!9", salt);

      expect(authHash).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(vaultKey).toBeDefined();
      expect(vaultKey.extractable).toBe(false);
      expect(vaultKey.algorithm.name).toBe("AES-GCM");
      expect(vaultKey.algorithm.length).toBe(256);
      expect(vaultKey.usages).toContain("encrypt");
      expect(vaultKey.usages).toContain("decrypt");

      await expect(globalThis.crypto.subtle.exportKey("raw", vaultKey)).rejects.toThrow();
    });

    it("is deterministic for identical inputs and domain-separated across salt and password case", async () => {
      const saltA = generateSalt();
      const saltB = generateSalt();

      const first = await deriveSecrets("MyMasterPass#2026", saltA, FAST_ITERATIONS);
      const repeat = await deriveSecrets("MyMasterPass#2026", saltA, FAST_ITERATIONS);
      const diffCase = await deriveSecrets("mymasterpass#2026", saltA, FAST_ITERATIONS);
      const diffSalt = await deriveSecrets("MyMasterPass#2026", saltB, FAST_ITERATIONS);

      expect(first.authHash).toBe(repeat.authHash);
      expect(first.authHash).not.toBe(diffCase.authHash);
      expect(first.authHash).not.toBe(diffSalt.authHash);
    });

    it("rejects empty password or malformed salt", async () => {
      const salt = generateSalt();
      await expect(deriveSecrets("", salt, FAST_ITERATIONS)).rejects.toThrow();
      await expect(deriveSecrets("ValidPass!1", "not-valid-hex", FAST_ITERATIONS)).rejects.toThrow();
      await expect(deriveSecrets("ValidPass!1", "abc", FAST_ITERATIONS)).rejects.toThrow();
      await expect(deriveSecrets("ValidPass!1", salt, 0)).rejects.toThrow();
    });
  });

  describe("createKeyCheck & verifyKeyCheck", () => {
    it("verifies valid key and rejects wrong key, tampered ciphertext, tampered IV, or missing input", async () => {
      const salt = generateSalt();
      const { vaultKey } = await deriveSecrets("VaultOwnerSecret!42", salt, FAST_ITERATIONS);
      const { vaultKey: wrongKey } = await deriveSecrets("DifferentSecret!42", salt, FAST_ITERATIONS);

      const checkA = await createKeyCheck(vaultKey);
      const checkB = await createKeyCheck(vaultKey);

      expect(checkA.ciphertext).toBeTruthy();
      expect(checkA.iv).toBeTruthy();
      expect(checkA.iv).not.toBe(checkB.iv);

      expect(await verifyKeyCheck(vaultKey, checkA)).toBe(true);
      expect(await verifyKeyCheck(wrongKey, checkA)).toBe(false);

      expect(
        await verifyKeyCheck(vaultKey, {
          ciphertext: flipFirstBase64Byte(checkA.ciphertext),
          iv: checkA.iv,
        }),
      ).toBe(false);

      expect(
        await verifyKeyCheck(vaultKey, {
          ciphertext: checkA.ciphertext,
          iv: flipFirstBase64Byte(checkA.iv),
        }),
      ).toBe(false);

      expect(await verifyKeyCheck(null, checkA)).toBe(false);
      expect(await verifyKeyCheck(vaultKey, null)).toBe(false);
      expect(await verifyKeyCheck(vaultKey, { ciphertext: "", iv: "" })).toBe(false);
    });
  });

  describe("encryptVaultEntry & decryptVaultEntry", () => {
    it("round-trips all vault entry fields and generates unique IVs per encryption", async () => {
      const salt = generateSalt();
      const { vaultKey } = await deriveSecrets("EntryMasterSecret!99", salt, FAST_ITERATIONS);
      const entryId = "550e8400-e29b-41d4-a716-446655440000";
      const entry = {
        site: "https://github.com",
        username: "security-engineer@example.com",
        password: "S3cur3!VaultEntryPassword#2026",
        notes: "2FA backup codes stored in hardware safe",
        category: "Work",
        updatedAt: "2026-12-18T06:00:00.000Z",
      };

      const enc1 = await encryptVaultEntry(entry, vaultKey, entryId);
      const enc2 = await encryptVaultEntry(entry, vaultKey, entryId);

      expect(enc1.version).toBe(VAULT_VERSION);
      expect(enc1.iv).not.toBe(enc2.iv);
      expect(enc1.encryptedPayload).not.toBe(enc2.encryptedPayload);
      expect(enc1.encryptedPayload).not.toContain("github.com");
      expect(enc1.encryptedPayload).not.toContain(entry.password);

      const decrypted = await decryptVaultEntry(enc1.encryptedPayload, enc1.iv, vaultKey, entryId);
      expect(decrypted).toEqual(entry);
    });

    it("rejects tampered ciphertext, wrong entryId AAD swap attack, and wrong vaultKey", async () => {
      const salt = generateSalt();
      const { vaultKey } = await deriveSecrets("OwnerKey!1234", salt, FAST_ITERATIONS);
      const { vaultKey: attackerKey } = await deriveSecrets("OtherKey!1234", salt, FAST_ITERATIONS);

      const entryId = "entry-001";
      const encrypted = await encryptVaultEntry(
        { site: "https://bank.example", username: "alice", password: "TopSecretPassword!1" },
        vaultKey,
        entryId,
      );

      // Tampered ciphertext
      await expect(
        decryptVaultEntry(
          flipFirstBase64Byte(encrypted.encryptedPayload),
          encrypted.iv,
          vaultKey,
          entryId,
        ),
      ).rejects.toThrow("DECRYPTION_FAILED");

      // Tampered IV
      await expect(
        decryptVaultEntry(
          encrypted.encryptedPayload,
          flipFirstBase64Byte(encrypted.iv),
          vaultKey,
          entryId,
        ),
      ).rejects.toThrow("DECRYPTION_FAILED");

      // Cross-entry ciphertext swap attack (wrong entryId AAD)
      await expect(
        decryptVaultEntry(encrypted.encryptedPayload, encrypted.iv, vaultKey, "entry-002"),
      ).rejects.toThrow("DECRYPTION_FAILED");

      // Wrong key
      await expect(
        decryptVaultEntry(encrypted.encryptedPayload, encrypted.iv, attackerKey, entryId),
      ).rejects.toThrow("DECRYPTION_FAILED");
    });
  });

  describe("generateStrongPassword", () => {
    it("enforces length bounds [8, 64] and guarantees inclusion of all enabled character classes", () => {
      expect(generateStrongPassword().length).toBe(20);
      expect(generateStrongPassword({ length: 4 }).length).toBe(8);
      expect(generateStrongPassword({ length: 128 }).length).toBe(64);

      for (let i = 0; i < 30; i += 1) {
        const pw = generateStrongPassword({
          length: 16,
          uppercase: true,
          lowercase: true,
          numbers: true,
          symbols: true,
        });
        expect(pw.length).toBe(16);
        expect(/[A-Z]/.test(pw)).toBe(true);
        expect(/[a-z]/.test(pw)).toBe(true);
        expect(/[0-9]/.test(pw)).toBe(true);
        expect(/[^A-Za-z0-9]/.test(pw)).toBe(true);
      }
    });

    it("honors disabled character sets and falls back safely when all are disabled", () => {
      const alphaNum = generateStrongPassword({
        length: 24,
        uppercase: false,
        lowercase: true,
        numbers: true,
        symbols: false,
      });
      expect(alphaNum).toMatch(/^[a-z0-9]{24}$/);

      const fallback = generateStrongPassword({
        length: 16,
        uppercase: false,
        lowercase: false,
        numbers: false,
        symbols: false,
      });
      expect(fallback).toMatch(/^[a-z0-9]{16}$/);
    });

    it("produces distinct passwords across consecutive runs", () => {
      const seen = new Set();
      for (let i = 0; i < 50; i += 1) {
        seen.add(generateStrongPassword({ length: 20 }));
      }
      expect(seen.size).toBe(50);
    });
  });

  describe("evaluatePasswordStrength", () => {
    it("scores weak and common passwords low with actionable feedback", () => {
      const empty = evaluatePasswordStrength("");
      expect(empty.score).toBe(0);
      expect(empty.entropyBits).toBe(0);

      const common = evaluatePasswordStrength("password");
      expect(common.score).toBe(0);
      expect(common.label).toBe("Very Weak");
      expect(common.feedback.length).toBeGreaterThan(0);

      const shortSimple = evaluatePasswordStrength("abc123");
      expect(shortSimple.score).toBe(0);
    });

    it("scores strong multi-class random passwords as Very Strong", () => {
      const strong = evaluatePasswordStrength("K9#mP2$vL8@qR4!xW7&n");
      expect(strong.score).toBe(4);
      expect(strong.label).toBe("Very Strong");
      expect(strong.entropyBits).toBeGreaterThanOrEqual(90);
      expect(strong.feedback).toEqual([]);
    });
  });
});
