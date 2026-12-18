const bcrypt = require("bcrypt");
const crypto = require("crypto");

const getBcryptRounds = () => (process.env.NODE_ENV === "test" ? 4 : 12);

const BCRYPT_ROUNDS = getBcryptRounds();

const dummyHashCache = new Map();

const getDummyHash = (rounds) => {
  if (!dummyHashCache.has(rounds)) {
    const hashPromise = bcrypt
      .hash("passop-timing-equalization-dummy-verifier", rounds)
      .catch((err) => {
        dummyHashCache.delete(rounds);
        throw err;
      });
    dummyHashCache.set(rounds, hashPromise);
  }
  return dummyHashCache.get(rounds);
};

const hashAuthVerifier = async (authHash) => {
  return bcrypt.hash(authHash, getBcryptRounds());
};

const compareDummyAuthVerifier = async (authHash) => {
  const dummyHash = await getDummyHash(getBcryptRounds());
  const candidate = typeof authHash === "string" ? authHash : "dummy-verifier";
  await bcrypt.compare(candidate, dummyHash);
  return false;
};

const compareAuthVerifier = async (authHash, storedHash) => {
  if (
    typeof authHash !== "string" ||
    typeof storedHash !== "string" ||
    !storedHash
  ) {
    await compareDummyAuthVerifier(authHash);
    return false;
  }

  return bcrypt.compare(authHash, storedHash);
};

const generateResetToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

const hashToken = (token) => {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
};

const deriveFakeSalt = (email, pepper) => {
  const key = pepper || "passop-fallback-pepper";
  const normalizedEmail = String(email || "").trim().toLowerCase();
  return crypto
    .createHmac("sha256", key)
    .update(`passop:kdf-salt:v1:${normalizedEmail}`)
    .digest("hex")
    .slice(0, 32);
};

module.exports = {
  BCRYPT_ROUNDS,
  getBcryptRounds,
  hashAuthVerifier,
  compareAuthVerifier,
  compareDummyAuthVerifier,
  generateResetToken,
  hashToken,
  deriveFakeSalt,
};
