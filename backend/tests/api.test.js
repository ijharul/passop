process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars-long-001";
process.env.SALT_PEPPER = "test-salt-pepper-at-least-32-chars-001";
process.env.ALLOWED_ORIGINS = "http://localhost:5173";
process.env.FRONTEND_URL = "http://localhost:5173";
delete process.env.GOOGLE_CLIENT_ID;

const { describe, test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const request = require("supertest");
const { ObjectId } = require("mongodb");

const { createApp } = require("../app");
const { setDbProvider, ensureIndexes } = require("../config/db");
const authService = require("../services/authService");
const breachService = require("../services/breachService");
const { hashToken } = require("../utils/cryptoUtils");

// ---------------------------------------------------------------------------
// In-Memory Mock MongoDB Adapter (MongoDB Driver v7 Semantics)
// ---------------------------------------------------------------------------

const isObjectId = (val) =>
  val instanceof ObjectId ||
  (val !== null && typeof val === "object" && val._bsontype === "ObjectId");

const isPlainObject = (val) =>
  val !== null &&
  typeof val === "object" &&
  !Array.isArray(val) &&
  !(val instanceof Date) &&
  !(val instanceof RegExp) &&
  !Buffer.isBuffer(val) &&
  !isObjectId(val);

const cloneValue = (val) => {
  if (val === null || val === undefined || typeof val !== "object") {
    return val;
  }
  if (isObjectId(val)) {
    return new ObjectId(String(val));
  }
  if (val instanceof Date) {
    return new Date(val.getTime());
  }
  if (Buffer.isBuffer(val)) {
    return Buffer.from(val);
  }
  if (Array.isArray(val)) {
    return val.map(cloneValue);
  }
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    out[k] = cloneValue(v);
  }
  return out;
};

const valuesEqual = (a, b) => {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) {
    return false;
  }
  if (isObjectId(a) && isObjectId(b)) {
    return String(a) === String(b);
  }
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => valuesEqual(item, b[idx]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (k) => Object.prototype.hasOwnProperty.call(b, k) && valuesEqual(a[k], b[k])
    );
  }
  return false;
};

const toComparable = (val) => {
  if (val instanceof Date) return val.getTime();
  if (isObjectId(val)) return String(val);
  return val;
};

const getField = (obj, path) => {
  if (!obj || typeof obj !== "object") return undefined;
  const parts = path.split(".");
  let curr = obj;
  for (const part of parts) {
    if (curr === null || curr === undefined || typeof curr !== "object") {
      return undefined;
    }
    curr = curr[part];
  }
  return curr;
};

const setField = (obj, path, value) => {
  const parts = path.split(".");
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!isPlainObject(curr[part])) {
      curr[part] = {};
    }
    curr = curr[part];
  }
  curr[parts[parts.length - 1]] = value;
};

const unsetField = (obj, path) => {
  const parts = path.split(".");
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!curr || typeof curr !== "object") {
      return;
    }
    curr = curr[part];
  }
  if (curr && typeof curr === "object") {
    delete curr[parts[parts.length - 1]];
  }
};

const isOperatorObject = (val) => {
  if (!isPlainObject(val)) return false;
  const keys = Object.keys(val);
  return keys.length > 0 && keys.every((k) => k.startsWith("$"));
};

const matchesCondition = (actual, expected) => {
  if (isOperatorObject(expected)) {
    for (const [op, opVal] of Object.entries(expected)) {
      if (op === "$eq") {
        if (opVal === null) {
          if (actual !== null && actual !== undefined) return false;
        } else if (!valuesEqual(actual, opVal)) {
          return false;
        }
      } else if (op === "$ne") {
        if (opVal === null) {
          if (actual === null || actual === undefined) return false;
        } else if (valuesEqual(actual, opVal)) {
          return false;
        }
      } else if (op === "$gt" || op === "$gte" || op === "$lt" || op === "$lte") {
        if (actual === null || actual === undefined) return false;
        const left = toComparable(actual);
        const right = toComparable(opVal);
        if (op === "$gt" && !(left > right)) return false;
        if (op === "$gte" && !(left >= right)) return false;
        if (op === "$lt" && !(left < right)) return false;
        if (op === "$lte" && !(left <= right)) return false;
      } else if (op === "$in") {
        if (!Array.isArray(opVal) || !opVal.some((item) => valuesEqual(actual, item))) {
          return false;
        }
      } else if (op === "$nin") {
        if (Array.isArray(opVal) && opVal.some((item) => valuesEqual(actual, item))) {
          return false;
        }
      } else if (op === "$exists") {
        const exists = actual !== undefined;
        if (Boolean(opVal) !== exists) return false;
      } else if (op === "$type") {
        if (opVal === "string" && typeof actual !== "string") return false;
        if (opVal === "number" && typeof actual !== "number") return false;
        if (opVal === "bool" && typeof actual !== "boolean") return false;
        if (opVal === "date" && !(actual instanceof Date)) return false;
        if (opVal === "object" && !isPlainObject(actual)) return false;
      }
    }
    return true;
  }

  if (expected === null) {
    return actual === null || actual === undefined;
  }
  if (expected instanceof RegExp) {
    return typeof actual === "string" && expected.test(actual);
  }
  return valuesEqual(actual, expected);
};

const matchesFilter = (doc, filter = {}) => {
  if (!filter || Object.keys(filter).length === 0) {
    return true;
  }

  for (const [key, expected] of Object.entries(filter)) {
    if (key === "$and") {
      if (!Array.isArray(expected) || !expected.every((sub) => matchesFilter(doc, sub))) {
        return false;
      }
      continue;
    }
    if (key === "$or") {
      if (!Array.isArray(expected) || !expected.some((sub) => matchesFilter(doc, sub))) {
        return false;
      }
      continue;
    }
    if (key === "$nor") {
      if (Array.isArray(expected) && expected.some((sub) => matchesFilter(doc, sub))) {
        return false;
      }
      continue;
    }

    const actual = getField(doc, key);
    if (!matchesCondition(actual, expected)) {
      return false;
    }
  }
  return true;
};

const applyProjection = (doc, projection) => {
  if (!projection || typeof projection !== "object") {
    return doc;
  }
  const entries = Object.entries(projection);
  if (entries.length === 0) {
    return doc;
  }

  const nonIdEntries = entries.filter(([k]) => k !== "_id");
  const isInclusion = nonIdEntries.some(([, v]) => v === 1 || v === true);

  if (isInclusion) {
    const projected = {};
    if (projection._id !== 0 && projection._id !== false && doc._id !== undefined) {
      projected._id = doc._id;
    }
    for (const [k, v] of nonIdEntries) {
      if (v === 1 || v === true) {
        const val = getField(doc, k);
        if (val !== undefined) {
          setField(projected, k, val);
        }
      }
    }
    return projected;
  }

  const projected = cloneValue(doc);
  for (const [k, v] of entries) {
    if (v === 0 || v === false) {
      unsetField(projected, k);
    }
  }
  return projected;
};

const extractEqualityFields = (filter = {}) => {
  const base = {};
  for (const [key, val] of Object.entries(filter)) {
    if (key.startsWith("$") || isOperatorObject(val)) {
      continue;
    }
    setField(base, key, cloneValue(val));
  }
  return base;
};

const applyUpdate = (doc, update = {}, { isInsert = false } = {}) => {
  if (update.$setOnInsert && isInsert) {
    for (const [k, v] of Object.entries(update.$setOnInsert)) {
      setField(doc, k, cloneValue(v));
    }
  }
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      setField(doc, k, cloneValue(v));
    }
  }
  if (update.$inc) {
    for (const [k, delta] of Object.entries(update.$inc)) {
      const current = getField(doc, k);
      const baseNum = typeof current === "number" ? current : 0;
      setField(doc, k, baseNum + delta);
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset)) {
      unsetField(doc, k);
    }
  }
  return doc;
};

const createMockCollection = (name) => {
  const docs = [];
  const indexes = [];

  const enforceUniqueIndexes = (candidate, excludeIdx = -1) => {
    for (const idx of indexes) {
      if (!idx.opts || !idx.opts.unique) {
        continue;
      }
      if (
        idx.opts.partialFilterExpression &&
        !matchesFilter(candidate, idx.opts.partialFilterExpression)
      ) {
        continue;
      }

      const fields = Object.keys(idx.spec);
      if (idx.opts.sparse) {
        const hasMissing = fields.some((f) => {
          const val = getField(candidate, f);
          return val === undefined || val === null;
        });
        if (hasMissing) {
          continue;
        }
      }

      for (let i = 0; i < docs.length; i += 1) {
        if (i === excludeIdx) continue;
        const existing = docs[i];
        const duplicate = fields.every((f) =>
          valuesEqual(getField(candidate, f), getField(existing, f))
        );
        if (duplicate) {
          const err = new Error(
            `E11000 duplicate key error collection: ${name} index: ${fields.join("_")}`
          );
          err.code = 11000;
          throw err;
        }
      }
    }
  };

  const collection = {
    _docs: docs,
    _indexes: indexes,

    async createIndex(spec, opts = {}) {
      const idxName = Object.entries(spec)
        .map(([k, v]) => `${k}_${v}`)
        .join("_");
      const existing = indexes.find((idx) => idx.name === idxName);
      if (!existing) {
        indexes.push({ name: idxName, spec: { ...spec }, opts: { ...opts } });
      }
      return idxName;
    },

    async findOne(filter = {}, opts = {}) {
      const found = docs.find((d) => matchesFilter(d, filter));
      if (!found) {
        return null;
      }
      const cloned = cloneValue(found);
      return opts.projection ? applyProjection(cloned, opts.projection) : cloned;
    },

    find(filter = {}, opts = {}) {
      let sortSpec = null;
      let limitCount = null;
      let skipCount = 0;
      let projectionSpec = opts.projection || null;

      const cursor = {
        sort(spec) {
          sortSpec = spec;
          return cursor;
        },
        skip(n) {
          skipCount = n;
          return cursor;
        },
        limit(n) {
          limitCount = n;
          return cursor;
        },
        project(spec) {
          projectionSpec = spec;
          return cursor;
        },
        async toArray() {
          let results = docs.filter((d) => matchesFilter(d, filter)).map(cloneValue);
          if (sortSpec) {
            const sortEntries = Object.entries(sortSpec);
            results.sort((a, b) => {
              for (const [field, dir] of sortEntries) {
                const va = toComparable(getField(a, field));
                const vb = toComparable(getField(b, field));
                if (va === vb) continue;
                if (va === undefined || va === null) return dir === -1 ? 1 : -1;
                if (vb === undefined || vb === null) return dir === -1 ? -1 : 1;
                if (va < vb) return dir === -1 ? 1 : -1;
                if (va > vb) return dir === -1 ? -1 : 1;
              }
              return 0;
            });
          }
          if (skipCount > 0) {
            results = results.slice(skipCount);
          }
          if (limitCount !== null) {
            results = results.slice(0, limitCount);
          }
          if (projectionSpec) {
            results = results.map((d) => applyProjection(d, projectionSpec));
          }
          return results;
        },
      };

      return cursor;
    },

    async insertOne(doc) {
      const stored = cloneValue(doc);
      if (stored._id === undefined) {
        stored._id = new ObjectId();
      }
      enforceUniqueIndexes(stored);
      docs.push(stored);
      return {
        acknowledged: true,
        insertedId: cloneValue(stored._id),
      };
    },

    async updateOne(filter, update, opts = {}) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx !== -1) {
        const candidate = cloneValue(docs[idx]);
        applyUpdate(candidate, update, { isInsert: false });
        enforceUniqueIndexes(candidate, idx);
        docs[idx] = candidate;
        return {
          acknowledged: true,
          matchedCount: 1,
          modifiedCount: 1,
          upsertedCount: 0,
          upsertedId: null,
        };
      }

      if (opts.upsert) {
        const candidate = extractEqualityFields(filter);
        applyUpdate(candidate, update, { isInsert: true });
        if (candidate._id === undefined) {
          candidate._id = new ObjectId();
        }
        enforceUniqueIndexes(candidate);
        docs.push(candidate);
        return {
          acknowledged: true,
          matchedCount: 0,
          modifiedCount: 0,
          upsertedCount: 1,
          upsertedId: cloneValue(candidate._id),
        };
      }

      return {
        acknowledged: true,
        matchedCount: 0,
        modifiedCount: 0,
        upsertedCount: 0,
        upsertedId: null,
      };
    },

    async findOneAndUpdate(filter, update, opts = {}) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx !== -1) {
        const before = cloneValue(docs[idx]);
        const after = cloneValue(docs[idx]);
        applyUpdate(after, update, { isInsert: false });
        enforceUniqueIndexes(after, idx);
        docs[idx] = after;
        return opts.returnDocument === "after" ? cloneValue(after) : before;
      }

      if (opts.upsert) {
        const candidate = extractEqualityFields(filter);
        applyUpdate(candidate, update, { isInsert: true });
        if (candidate._id === undefined) {
          candidate._id = new ObjectId();
        }
        enforceUniqueIndexes(candidate);
        docs.push(candidate);
        return opts.returnDocument === "after" ? cloneValue(candidate) : null;
      }

      return null;
    },

    async deleteOne(filter) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx === -1) {
        return { acknowledged: true, deletedCount: 0 };
      }
      docs.splice(idx, 1);
      return { acknowledged: true, deletedCount: 1 };
    },

    async deleteMany(filter = {}) {
      let deletedCount = 0;
      for (let i = docs.length - 1; i >= 0; i -= 1) {
        if (matchesFilter(docs[i], filter)) {
          docs.splice(i, 1);
          deletedCount += 1;
        }
      }
      return { acknowledged: true, deletedCount };
    },

    async bulkWrite(ops = []) {
      let insertedCount = 0;
      let matchedCount = 0;
      let modifiedCount = 0;
      let deletedCount = 0;
      let upsertedCount = 0;
      const upsertedIds = {};

      for (let i = 0; i < ops.length; i += 1) {
        const op = ops[i];
        if (op.updateOne) {
          const { filter, update, upsert } = op.updateOne;
          const res = await collection.updateOne(filter, update, { upsert });
          matchedCount += res.matchedCount;
          modifiedCount += res.modifiedCount;
          upsertedCount += res.upsertedCount;
          if (res.upsertedId !== null) {
            upsertedIds[i] = res.upsertedId;
          }
        } else if (op.insertOne) {
          await collection.insertOne(op.insertOne.document);
          insertedCount += 1;
        } else if (op.deleteOne) {
          const res = await collection.deleteOne(op.deleteOne.filter);
          deletedCount += res.deletedCount;
        }
      }

      return {
        acknowledged: true,
        insertedCount,
        matchedCount,
        modifiedCount,
        deletedCount,
        upsertedCount,
        upsertedIds,
      };
    },
  };

  return collection;
};

const createMockDb = () => {
  const collections = new Map();
  return {
    collection(name) {
      if (!collections.has(name)) {
        collections.set(name, createMockCollection(name));
      }
      return collections.get(name);
    },
    async command() {
      return { ok: 1 };
    },
  };
};

// ---------------------------------------------------------------------------
// Test Fixture & HTTP Helpers
// ---------------------------------------------------------------------------

const makeSalt = () => crypto.randomBytes(16).toString("hex");
const makeAuthHash = () => crypto.randomBytes(32).toString("base64url");
const makeKeyCheck = () => ({
  ciphertext: crypto.randomBytes(48).toString("base64"),
  iv: crypto.randomBytes(12).toString("base64"),
});

const makeSignupPayload = (overrides = {}) => ({
  name: "Alice Vault",
  email: "alice@example.com",
  authHash: makeAuthHash(),
  kdfSalt: makeSalt(),
  kdfIterations: 600000,
  keyCheck: makeKeyCheck(),
  ...overrides,
});

const makeVaultItem = (overrides = {}) => ({
  id: crypto.randomUUID(),
  encryptedPayload: crypto.randomBytes(96).toString("base64"),
  iv: crypto.randomBytes(12).toString("base64"),
  version: 2,
  ...overrides,
});

const findCookie = (res, cookieName) => {
  const cookies = res.headers["set-cookie"] || [];
  return cookies.find((c) => c.startsWith(`${cookieName}=`)) || null;
};

const cookiePair = (rawSetCookie) => rawSetCookie.split(";")[0];

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const extractResetUrlFromMail = (mailOptions) => {
  const source =
    (mailOptions && typeof mailOptions.text === "string" && mailOptions.text) ||
    (mailOptions && typeof mailOptions.html === "string"
      ? mailOptions.html.replace(/&amp;/g, "&")
      : "");
  const match = source.match(/https?:\/\/[^\s"'<>]+/);
  return match ? match[0] : null;
};

const signupAndLogin = async (app, overrides = {}) => {
  const payload = makeSignupPayload(overrides);
  const signupRes = await request(app).post("/api/v1/auth/signup").send(payload);
  assert.equal(signupRes.status, 201);

  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: payload.email, authHash: payload.authHash });
  assert.equal(loginRes.status, 200);

  const rawRefreshCookie = findCookie(loginRes, "passop_refresh");
  assert.ok(rawRefreshCookie, "Expected passop_refresh cookie on login");

  return {
    payload,
    accessToken: loginRes.body.accessToken,
    user: loginRes.body.user,
    rawRefreshCookie,
    refreshCookieHeader: cookiePair(rawRefreshCookie),
  };
};

// ---------------------------------------------------------------------------
// Integration & Security Test Suites
// ---------------------------------------------------------------------------

let mockDb;
let app;

beforeEach(async () => {
  mockDb = createMockDb();
  setDbProvider(() => mockDb);
  await ensureIndexes();

  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.BREVO_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
  delete process.env.GMAIL_USER;
  delete process.env.GMAIL_APP_PASSWORD;
  process.env.ALLOWED_ORIGINS = "http://localhost:5173";
  process.env.FRONTEND_URL = "http://localhost:5173";

  authService.setGoogleVerifier(null);
  authService.setMailSender(null);
  authService.setMailFetchImpl(null);
  breachService.setFetchImpl(null);

  app = createApp({ disableRateLimit: true });
});

afterEach(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.BREVO_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
  delete process.env.GMAIL_USER;
  delete process.env.GMAIL_APP_PASSWORD;
  authService.setGoogleVerifier(null);
  authService.setMailSender(null);
  authService.setMailFetchImpl(null);
  breachService.setFetchImpl(null);
});

describe("1. Health & Security Headers", () => {
  test("GET /health returns 200 with ok status, ISO timestamp, Helmet headers, and no x-powered-by", async () => {
    const res = await request(app).get("/health");

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(typeof res.body.timestamp, "string");
    assert.ok(
      !Number.isNaN(Date.parse(res.body.timestamp)),
      "timestamp should be valid ISO date"
    );

    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(
      Boolean(res.headers["x-frame-options"] || res.headers["content-security-policy"]),
      "Helmet should set X-Frame-Options or Content-Security-Policy"
    );
    assert.equal(res.headers["x-powered-by"], undefined);
  });

  test("Unknown route returns 404 JSON with NOT_FOUND code", async () => {
    const res = await request(app).get("/api/v1/nonexistent-endpoint");

    assert.equal(res.status, 404);
    assert.equal(res.body.code, "NOT_FOUND");
  });
});

describe("2. Strict CORS Enforcement", () => {
  test("Allowed origin receives matching Access-Control-Allow-Origin and credentials header", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", "http://localhost:5173");

    assert.equal(res.status, 200);
    assert.equal(res.headers["access-control-allow-origin"], "http://localhost:5173");
    assert.equal(res.headers["access-control-allow-credentials"], "true");
  });

  test("Disallowed Vercel subdomain https://evil.vercel.app is rejected with 403 CORS_NOT_ALLOWED", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", "https://evil.vercel.app");

    assert.equal(res.status, 403);
    assert.equal(res.body.code, "CORS_NOT_ALLOWED");
    assert.equal(res.headers["access-control-allow-origin"], undefined);
  });

  test("Disallowed external origin https://attacker.example.com is rejected with 403 CORS_NOT_ALLOWED", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", "https://attacker.example.com");

    assert.equal(res.status, 403);
    assert.equal(res.body.code, "CORS_NOT_ALLOWED");
    assert.equal(res.headers["access-control-allow-origin"], undefined);
  });
});

describe("3. Anti-Enumeration /api/v1/auth/kdf-params", () => {
  test("Unknown emails return deterministic 32-hex fake salts that differ across distinct emails", async () => {
    const first = await request(app)
      .post("/api/v1/auth/kdf-params")
      .send({ email: "ghost-one@example.com" });
    const repeat = await request(app)
      .post("/api/v1/auth/kdf-params")
      .send({ email: "ghost-one@example.com" });
    const other = await request(app)
      .post("/api/v1/auth/kdf-params")
      .send({ email: "ghost-two@example.com" });

    assert.equal(first.status, 200);
    assert.equal(repeat.status, 200);
    assert.equal(other.status, 200);

    assert.match(first.body.kdfSalt, /^[0-9a-f]{32}$/);
    assert.equal(typeof first.body.kdfIterations, "number");
    assert.ok(first.body.kdfIterations >= 100000);

    assert.equal(repeat.body.kdfSalt, first.body.kdfSalt);
    assert.equal(repeat.body.kdfIterations, first.body.kdfIterations);
    assert.notEqual(other.body.kdfSalt, first.body.kdfSalt);
  });

  test("Existing signed-up user returns their real stored kdfSalt and kdfIterations", async () => {
    const payload = makeSignupPayload({
      email: "registered@example.com",
      kdfSalt: "a1b2c3d4e5f60718293a4b5c6d7e8f90",
      kdfIterations: 650000,
    });

    const signupRes = await request(app).post("/api/v1/auth/signup").send(payload);
    assert.equal(signupRes.status, 201);

    const kdfRes = await request(app)
      .post("/api/v1/auth/kdf-params")
      .send({ email: "REGISTERED@example.com" });

    assert.equal(kdfRes.status, 200);
    assert.equal(kdfRes.body.kdfSalt, payload.kdfSalt);
    assert.equal(kdfRes.body.kdfIterations, 650000);
  });
});

describe("4. Full Auth + Refresh + Vault CRUD + Logout Revocation Lifecycle", () => {
  test("Signup, duplicate rejection, sanitized login, identical invalid-login errors, refresh, vault CRUD, and logout revocation", async () => {
    const signupPayload = makeSignupPayload({ email: "lifecycle@example.com" });

    // Signup -> 201
    const signupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send(signupPayload);
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.body.msg, "Account created successfully");

    // Duplicate email -> 409
    const dupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send(signupPayload);
    assert.equal(dupRes.status, 409);

    // Wrong verifier vs nonexistent user -> identical 401 response message & code
    const wrongVerifierRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: signupPayload.email, authHash: makeAuthHash() });
    const unknownUserRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "nobody@example.com", authHash: makeAuthHash() });

    assert.equal(wrongVerifierRes.status, 401);
    assert.equal(unknownUserRes.status, 401);
    assert.equal(wrongVerifierRes.body.msg, unknownUserRes.body.msg);
    assert.equal(wrongVerifierRes.body.code, unknownUserRes.body.code);

    // Valid login -> 200 + sanitized user + HttpOnly SameSite=Lax refresh cookie
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: signupPayload.email, authHash: signupPayload.authHash });

    assert.equal(loginRes.status, 200);
    assert.equal(typeof loginRes.body.accessToken, "string");
    assert.ok(loginRes.body.accessToken.length > 20);
    assert.equal(loginRes.body.user.email, signupPayload.email);
    assert.equal(loginRes.body.user.hasVaultKey, true);

    assert.equal("passwordHash" in loginRes.body.user, false);
    assert.equal("tokenVersion" in loginRes.body.user, false);
    assert.equal("resetTokenHash" in loginRes.body.user, false);
    assert.equal("googleId" in loginRes.body.user, false);

    const rawRefreshCookie = findCookie(loginRes, "passop_refresh");
    assert.ok(rawRefreshCookie, "passop_refresh Set-Cookie header must be set");
    assert.match(rawRefreshCookie, /HttpOnly/i);
    assert.match(rawRefreshCookie, /SameSite=Lax/i);

    const refreshCookieHeader = cookiePair(rawRefreshCookie);
    const accessToken = loginRes.body.accessToken;

    // Refresh with cookie -> 200 with fresh accessToken
    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", refreshCookieHeader);

    assert.equal(refreshRes.status, 200);
    assert.equal(typeof refreshRes.body.accessToken, "string");
    assert.equal(refreshRes.body.user.email, signupPayload.email);

    // Vault CRUD: create two entries with distinct timestamps
    const entry1 = makeVaultItem();
    const create1 = await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`)
      .send(entry1);
    assert.equal(create1.status, 201);
    assert.equal(create1.body.item.id, entry1.id);
    assert.equal(create1.body.item.version, 2);

    await delay(25);

    const entry2 = makeVaultItem();
    const create2 = await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`)
      .send(entry2);
    assert.equal(create2.status, 201);

    // GET /api/v1/passwords -> sorted by updatedAt: -1 with Cache-Control: no-store, private
    const listRes = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.headers["cache-control"], "no-store, private");
    assert.equal(listRes.body.items.length, 2);
    assert.equal(listRes.body.items[0].id, entry2.id);
    assert.equal(listRes.body.items[1].id, entry1.id);

    // PUT /api/v1/passwords/:id -> atomically updates existing entry & bumps updatedAt
    await delay(25);
    const updatedPayload = {
      encryptedPayload: crypto.randomBytes(112).toString("base64"),
      iv: crypto.randomBytes(12).toString("base64"),
      version: 2,
    };
    const updateRes = await request(app)
      .put(`/api/v1/passwords/${entry1.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send(updatedPayload);
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.item.id, entry1.id);
    assert.equal(updateRes.body.item.encryptedPayload, updatedPayload.encryptedPayload);

    // Nonexistent PUT -> 404
    const missingId = crypto.randomUUID();
    const missingPut = await request(app)
      .put(`/api/v1/passwords/${missingId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send(updatedPayload);
    assert.equal(missingPut.status, 404);

    // Verify entry1 is now first after update
    const listAfterUpdate = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(listAfterUpdate.status, 200);
    assert.equal(listAfterUpdate.body.items[0].id, entry1.id);

    // POST /api/v1/passwords/import -> upserts new + existing entries
    const importedNew = makeVaultItem();
    const importedOverwrite = makeVaultItem({ id: entry2.id });
    const importRes = await request(app)
      .post("/api/v1/passwords/import")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ items: [importedNew, importedOverwrite] });
    assert.equal(importRes.status, 200);
    assert.equal(importRes.body.imported, 2);

    const listAfterImport = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(listAfterImport.status, 200);
    assert.equal(listAfterImport.body.items.length, 3);
    const overwrittenInList = listAfterImport.body.items.find((i) => i.id === entry2.id);
    assert.equal(
      overwrittenInList.encryptedPayload,
      importedOverwrite.encryptedPayload
    );

    // DELETE /api/v1/passwords/:id -> 200, second delete -> 404
    const deleteRes = await request(app)
      .delete(`/api/v1/passwords/${entry1.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(deleteRes.status, 200);
    assert.deepEqual(deleteRes.body, { deleted: true, id: entry1.id });

    const secondDeleteRes = await request(app)
      .delete(`/api/v1/passwords/${entry1.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(secondDeleteRes.status, 404);

    // Logout revokes old access JWT AND refresh cookie immediately
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Cookie", refreshCookieHeader);
    assert.equal(logoutRes.status, 200);
    assert.equal(typeof logoutRes.body.msg, "string");

    const clearedCookie = findCookie(logoutRes, "passop_refresh");
    assert.ok(clearedCookie, "Logout should clear passop_refresh cookie");
    assert.match(clearedCookie, /passop_refresh=;/);

    const postLogoutVault = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(postLogoutVault.status, 401);

    const postLogoutRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", refreshCookieHeader);
    assert.equal(postLogoutRefresh.status, 401);
  });

  test("Cross-user vault isolation prevents another authenticated user from reading or mutating entries", async () => {
    const alice = await signupAndLogin(app, { email: "owner-alice@example.com" });
    const bob = await signupAndLogin(app, { email: "other-bob@example.com" });

    const aliceItem = makeVaultItem();
    const created = await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${alice.accessToken}`)
      .send(aliceItem);
    assert.equal(created.status, 201);

    const bobList = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${bob.accessToken}`);
    assert.equal(bobList.status, 200);
    assert.deepEqual(bobList.body.items, []);

    const bobUpdate = await request(app)
      .put(`/api/v1/passwords/${aliceItem.id}`)
      .set("Authorization", `Bearer ${bob.accessToken}`)
      .send({
        encryptedPayload: crypto.randomBytes(64).toString("base64"),
        iv: crypto.randomBytes(12).toString("base64"),
        version: 2,
      });
    assert.equal(bobUpdate.status, 404);

    const bobDelete = await request(app)
      .delete(`/api/v1/passwords/${aliceItem.id}`)
      .set("Authorization", `Bearer ${bob.accessToken}`);
    assert.equal(bobDelete.status, 404);
  });
});

describe("5. NoSQL Injection & Mass Assignment Defense (Zod Validation)", () => {
  test("Rejects MongoDB operator injection on /login, /forgot-password, and /reset-password with 400", async () => {
    const loginInjection = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: { $ne: null }, authHash: { $ne: null } });
    assert.equal(loginInjection.status, 400);
    assert.equal(loginInjection.body.code, "VALIDATION_ERROR");

    const forgotInjection = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: { $gt: "" } });
    assert.equal(forgotInjection.status, 400);
    assert.equal(forgotInjection.body.code, "VALIDATION_ERROR");

    const resetInjection = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        email: { $ne: null },
        token: { $ne: null },
        authHash: makeAuthHash(),
        kdfSalt: makeSalt(),
        kdfIterations: 600000,
        keyCheck: makeKeyCheck(),
        confirmVaultWipe: true,
      });
    assert.equal(resetInjection.status, 400);
    assert.equal(resetInjection.body.code, "VALIDATION_ERROR");
  });

  test("Rejects mass assignment fields on /signup with 400", async () => {
    const res = await request(app)
      .post("/api/v1/auth/signup")
      .send({
        ...makeSignupPayload({ email: "mass-assign@example.com" }),
        provider: "admin",
        _id: new ObjectId().toHexString(),
        tokenVersion: 99,
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");

    const storedUser = await mockDb
      .collection("users")
      .findOne({ email: "mass-assign@example.com" });
    assert.equal(storedUser, null);
  });

  test("Rejects plaintext vault fields (site, username, password) on POST /api/v1/passwords with 400", async () => {
    const { accessToken } = await signupAndLogin(app, {
      email: "zk-strict@example.com",
    });

    const plaintextOnly = await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        site: "https://bank.example.com",
        username: "alice",
        password: "SuperSecretPlaintextPassword!",
      });
    assert.equal(plaintextOnly.status, 400);
    assert.equal(plaintextOnly.body.code, "VALIDATION_ERROR");

    const mixedWithPlaintext = await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        ...makeVaultItem(),
        site: "https://bank.example.com",
        username: "alice",
        password: "SuperSecretPlaintextPassword!",
      });
    assert.equal(mixedWithPlaintext.status, 400);
    assert.equal(mixedWithPlaintext.body.code, "VALIDATION_ERROR");
  });
});

describe("6. Google OAuth Security & Vault Key Setup", () => {
  test("Returns 503 when GOOGLE_CLIENT_ID is unset", async () => {
    delete process.env.GOOGLE_CLIENT_ID;

    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ credential: "mock-google-id-token-unconfigured-0001" });

    assert.equal(res.status, 503);
  });

  test("Blocks pre-account takeover with 409 ACCOUNT_EXISTS_LOCAL when local account exists", async () => {
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";

    const localSignup = makeSignupPayload({ email: "local-owner@example.com" });
    const signupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send(localSignup);
    assert.equal(signupRes.status, 201);

    authService.setGoogleVerifier(async () => ({
      email: "local-owner@example.com",
      email_verified: true,
      name: "Attacker OAuth",
      sub: "google-sub-takeover-attempt",
    }));

    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ credential: "mock-google-id-token-local-conflict-0002" });

    assert.equal(res.status, 409);
    assert.equal(res.body.code, "ACCOUNT_EXISTS_LOCAL");
  });

  test("Rejects unverified Google emails (email_verified: false) with 401", async () => {
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";

    authService.setGoogleVerifier(async () => ({
      email: "unverified-google@example.com",
      email_verified: false,
      name: "Unverified User",
      sub: "google-sub-unverified",
    }));

    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ credential: "mock-google-id-token-unverified-0003" });

    assert.equal(res.status, 401);
  });

  test("Creates new verified Google user with hasVaultKey: false, configures vault key once, and rejects duplicate setup with 409", async () => {
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";

    authService.setGoogleVerifier(async () => ({
      email: "google-user@example.com",
      email_verified: true,
      name: "Google Vault User",
      sub: "google-sub-verified-999",
    }));

    const loginRes = await request(app)
      .post("/api/v1/auth/google")
      .send({ credential: "mock-google-id-token-verified-0004" });

    assert.equal(loginRes.status, 200);
    assert.equal(typeof loginRes.body.accessToken, "string");
    assert.equal(loginRes.body.user.email, "google-user@example.com");
    assert.equal(loginRes.body.user.provider, "google");
    assert.equal(loginRes.body.user.hasVaultKey, false);
    assert.equal("googleId" in loginRes.body.user, false);

    const refreshCookie = findCookie(loginRes, "passop_refresh");
    assert.ok(refreshCookie, "Google login should set passop_refresh cookie");
    assert.match(refreshCookie, /HttpOnly/i);

    const vaultKeyPayload = {
      kdfSalt: makeSalt(),
      kdfIterations: 600000,
      keyCheck: makeKeyCheck(),
    };

    const setupRes = await request(app)
      .post("/api/v1/auth/vault-key")
      .set("Authorization", `Bearer ${loginRes.body.accessToken}`)
      .send(vaultKeyPayload);

    assert.equal(setupRes.status, 200);
    assert.equal(typeof setupRes.body.msg, "string");
    assert.equal(setupRes.body.user.hasVaultKey, true);
    assert.equal(setupRes.body.user.kdfSalt, vaultKeyPayload.kdfSalt);
    assert.equal(setupRes.body.user.kdfIterations, vaultKeyPayload.kdfIterations);

    // Calling vault-key setup a second time returns 409
    const duplicateSetupRes = await request(app)
      .post("/api/v1/auth/vault-key")
      .set("Authorization", `Bearer ${loginRes.body.accessToken}`)
      .send({
        kdfSalt: makeSalt(),
        kdfIterations: 600000,
        keyCheck: makeKeyCheck(),
      });

    assert.equal(duplicateSetupRes.status, 409);
  });
});

describe("7. Password Reset Flow (Hashed Token, Revocation, Vault Wipe, Mail Failure Cleanup)", () => {
  const GENERIC_MSG =
    "If an account exists for that email, a password reset link has been sent.";

  test("Forgot password returns 503 EMAIL_NOT_CONFIGURED identically for existing and unknown emails when no mail transport is configured", async () => {
    const email = "no-mailer@example.com";
    await signupAndLogin(app, { email });

    const existingRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });
    const unknownRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody-no-mailer@example.com" });

    assert.equal(existingRes.status, 503);
    assert.equal(existingRes.body.code, "EMAIL_NOT_CONFIGURED");
    assert.equal(unknownRes.status, 503);
    assert.equal(unknownRes.body.code, "EMAIL_NOT_CONFIGURED");
    assert.equal(existingRes.body.msg, unknownRes.body.msg);

    const userDoc = await mockDb.collection("users").findOne({ email });
    assert.equal(userDoc.resetTokenHash, undefined);
    assert.equal(userDoc.resetExpires, undefined);
  });

  test("BREVO_API_KEY without MAIL_FROM or GMAIL_USER returns 503 EMAIL_NOT_CONFIGURED", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-missing-sender";

    const res = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "missing-sender@example.com" });

    assert.equal(res.status, 503);
    assert.equal(res.body.code, "EMAIL_NOT_CONFIGURED");
  });

  test("Sends password reset via Brevo HTTPS API (preferred over Resend when both are set)", async () => {
    const email = "brevo-user@example.com";
    await signupAndLogin(app, { email });

    process.env.BREVO_API_KEY = "xkeysib-test-key-123";
    process.env.RESEND_API_KEY = "re_test_secondary_456";
    process.env.MAIL_FROM = "VaultX Security <sender@example.com>";

    let capturedUrl = null;
    let capturedOpts = null;
    authService.setMailFetchImpl(async (url, opts) => {
      capturedUrl = url;
      capturedOpts = opts;
      return { ok: true, status: 201, async text() { return "{}"; } };
    });

    const res = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });

    assert.equal(res.status, 200);
    assert.equal(res.body.msg, GENERIC_MSG);
    assert.equal(capturedUrl, "https://api.brevo.com/v3/smtp/email");
    assert.equal(capturedOpts.method, "POST");
    assert.equal(capturedOpts.headers["api-key"], "xkeysib-test-key-123");

    const body = JSON.parse(capturedOpts.body);
    assert.deepEqual(body.sender, {
      name: "VaultX Security",
      email: "sender@example.com",
    });
    assert.deepEqual(body.to, [{ email }]);
    assert.match(body.textContent, /\/reset-password\?token=[0-9a-f]{64}/);
    assert.match(body.htmlContent, /\/reset-password\?token=[0-9a-f]{64}/);
  });

  test("Sends password reset via Resend HTTPS API with default sender and cleans up DB on non-OK response", async () => {
    const email = "resend-user@example.com";
    await signupAndLogin(app, { email });

    process.env.RESEND_API_KEY = "re_test_key_789";

    let capturedUrl = null;
    let capturedOpts = null;
    authService.setMailFetchImpl(async (url, opts) => {
      capturedUrl = url;
      capturedOpts = opts;
      return { ok: true, status: 200, async text() { return '{"id":"email_1"}'; } };
    });

    const okRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });

    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.msg, GENERIC_MSG);
    assert.equal(capturedUrl, "https://api.resend.com/emails");
    assert.equal(capturedOpts.headers.Authorization, "Bearer re_test_key_789");

    const body = JSON.parse(capturedOpts.body);
    assert.equal(body.from, "VaultX <onboarding@resend.dev>");
    assert.deepEqual(body.to, [email]);
    assert.match(body.text, /\/reset-password\?token=[0-9a-f]{64}/);

    // Clear cooldown and simulate upstream failure -> generic 200 + DB cleanup
    const failEmail = "resend-fail@example.com";
    await signupAndLogin(app, { email: failEmail });
    authService.setMailFetchImpl(async () => ({
      ok: false,
      status: 403,
      async text() {
        return '{"message":"domain not verified"}';
      },
    }));

    const failRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: failEmail });

    assert.equal(failRes.status, 200);
    assert.equal(failRes.body.msg, GENERIC_MSG);

    const failedDoc = await mockDb.collection("users").findOne({ email: failEmail });
    assert.equal(failedDoc.resetTokenHash, undefined);
    assert.equal(failedDoc.resetExpires, undefined);
    assert.equal(failedDoc.resetRequestedAt, undefined);
  });

  test("Signup with an email owned by a Google account returns 409 mentioning Google Sign-In", async () => {
    const email = "google-existing@example.com";
    await mockDb.collection("users").insertOne({
      name: "Google Owner",
      email,
      provider: "google",
      googleId: "google-sub-existing",
      hasVaultKey: false,
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app)
      .post("/api/v1/auth/signup")
      .send(makeSignupPayload({ email }));

    assert.equal(res.status, 409);
    assert.equal(res.body.code, "EMAIL_EXISTS");
    assert.match(res.body.msg, /Google Sign-In/i);
  });

  test("Legacy local account (password field, no passwordHash) can reset and cleans up legacy password field", async () => {
    const email = "legacy-local@example.com";
    await mockDb.collection("users").insertOne({
      name: "Legacy User",
      email,
      provider: "local",
      password: "legacy-bcrypt-hash-placeholder",
      createdAt: new Date(),
    });

    let capturedMail = null;
    authService.setMailSender(async (mailOptions) => {
      capturedMail = mailOptions;
    });

    const forgotRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });
    assert.equal(forgotRes.status, 200);
    assert.ok(capturedMail);

    const resetUrl = extractResetUrlFromMail(capturedMail);
    const rawToken = new URL(resetUrl).searchParams.get("token");

    const resetRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        email,
        token: rawToken,
        authHash: makeAuthHash(),
        kdfSalt: makeSalt(),
        kdfIterations: 600000,
        keyCheck: makeKeyCheck(),
        confirmVaultWipe: true,
      });
    assert.equal(resetRes.status, 200);

    const migrated = await mockDb.collection("users").findOne({ email });
    assert.equal(migrated.password, undefined);
    assert.equal(typeof migrated.passwordHash, "string");
    assert.equal(migrated.hasVaultKey, true);
  });

  test("Forgot password on unknown email returns generic 200 and sends no mail", async () => {
    let mailCallCount = 0;
    authService.setMailSender(async () => {
      mailCallCount += 1;
    });

    const res = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nonexistent-reset@example.com" });

    assert.equal(res.status, 200);
    assert.equal(res.body.msg, GENERIC_MSG);
    assert.equal(mailCallCount, 0);
  });

  test("Failed mail delivery returns generic 200 and cleans up resetTokenHash/resetExpires in DB", async () => {
    const email = "mail-fail@example.com";
    await signupAndLogin(app, { email });

    authService.setMailSender(async () => {
      throw new Error("SMTP connection refused");
    });

    const res = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });

    assert.equal(res.status, 200);
    assert.equal(res.body.msg, GENERIC_MSG);

    const userDoc = await mockDb.collection("users").findOne({ email });
    assert.ok(userDoc);
    assert.equal(userDoc.resetTokenHash, undefined);
    assert.equal(userDoc.resetExpires, undefined);
    assert.equal(userDoc.resetRequestedAt, undefined);
  });

  test("Full reset lifecycle: hashed token in DB, confirmVaultWipe required, wrong token rejected, tokenVersion revocation, vault wipe, replay blocked", async () => {
    const email = "reset+user@example.com";
    const session = await signupAndLogin(app, { email });

    // Seed vault entries that must be wiped on password reset
    const itemA = makeVaultItem();
    const itemB = makeVaultItem();
    await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${session.accessToken}`)
      .send(itemA)
      .expect(201);
    await request(app)
      .post("/api/v1/passwords")
      .set("Authorization", `Bearer ${session.accessToken}`)
      .send(itemB)
      .expect(201);

    let capturedMail = null;
    authService.setMailSender(async (mailOptions) => {
      capturedMail = mailOptions;
    });

    const forgotRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email });

    assert.equal(forgotRes.status, 200);
    assert.equal(forgotRes.body.msg, GENERIC_MSG);
    assert.ok(capturedMail, "Expected password reset email to be sent");
    assert.equal(capturedMail.to, email);

    const resetUrl = extractResetUrlFromMail(capturedMail);
    assert.ok(resetUrl, "Reset email must contain a reset URL");
    assert.ok(
      resetUrl.includes(`email=${encodeURIComponent(email)}`),
      "Reset URL must include URL-encoded email query parameter"
    );

    const parsedUrl = new URL(resetUrl);
    const rawToken = parsedUrl.searchParams.get("token");
    assert.match(rawToken, /^[0-9a-f]{64}$/);
    assert.equal(parsedUrl.searchParams.get("email"), email);

    // Assert ONLY sha256(token) is stored in DB, NEVER the raw token
    const userDoc = await mockDb.collection("users").findOne({ email });
    assert.equal(userDoc.resetTokenHash, hashToken(rawToken));
    assert.equal(userDoc.resetToken, undefined);
    assert.equal(JSON.stringify(userDoc).includes(rawToken), false);
    assert.ok(userDoc.resetExpires instanceof Date);

    const newAuthHash = makeAuthHash();
    const newKdfSalt = makeSalt();
    const newKeyCheck = makeKeyCheck();

    // Missing confirmVaultWipe: true -> 400
    const noConfirmRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        email,
        token: rawToken,
        authHash: newAuthHash,
        kdfSalt: newKdfSalt,
        kdfIterations: 600000,
        keyCheck: newKeyCheck,
        confirmVaultWipe: false,
      });
    assert.equal(noConfirmRes.status, 400);

    // Wrong 64-hex token -> 400 INVALID_RESET_TOKEN
    const wrongToken = crypto.randomBytes(32).toString("hex");
    const wrongTokenRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        email,
        token: wrongToken,
        authHash: newAuthHash,
        kdfSalt: newKdfSalt,
        kdfIterations: 600000,
        keyCheck: newKeyCheck,
        confirmVaultWipe: true,
      });
    assert.equal(wrongTokenRes.status, 400);
    assert.equal(wrongTokenRes.body.code, "INVALID_RESET_TOKEN");

    // Valid token -> 200
    const resetRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        email,
        token: rawToken,
        authHash: newAuthHash,
        kdfSalt: newKdfSalt,
        kdfIterations: 600000,
        keyCheck: newKeyCheck,
        confirmVaultWipe: true,
      });
    assert.equal(resetRes.status, 200);
    assert.equal(typeof resetRes.body.msg, "string");

    // Old access JWT immediately returns 401 due to incremented tokenVersion
    const oldAccessCheck = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${session.accessToken}`);
    assert.equal(oldAccessCheck.status, 401);

    // Old refresh cookie also immediately revoked
    const oldRefreshCheck = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", session.refreshCookieHeader);
    assert.equal(oldRefreshCheck.status, 401);

    // Replaying the same token returns 400 INVALID_RESET_TOKEN
    const replayRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        email,
        token: rawToken,
        authHash: makeAuthHash(),
        kdfSalt: makeSalt(),
        kdfIterations: 600000,
        keyCheck: makeKeyCheck(),
        confirmVaultWipe: true,
      });
    assert.equal(replayRes.status, 400);
    assert.equal(replayRes.body.code, "INVALID_RESET_TOKEN");

    // Old verifier fails; new verifier logs in and sees an empty wiped vault
    const oldLoginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, authHash: session.payload.authHash });
    assert.equal(oldLoginRes.status, 401);

    const newLoginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, authHash: newAuthHash });
    assert.equal(newLoginRes.status, 200);

    const wipedVaultRes = await request(app)
      .get("/api/v1/passwords")
      .set("Authorization", `Bearer ${newLoginRes.body.accessToken}`);
    assert.equal(wipedVaultRes.status, 200);
    assert.deepEqual(wipedVaultRes.body.items, []);
  });
});

describe("8. Zero-Knowledge Breach Range Proxy (/api/v1/breach/range/:prefix)", () => {
  test("Requires authentication (401 without Bearer token)", async () => {
    const res = await request(app).get("/api/v1/breach/range/5BAA6");
    assert.equal(res.status, 401);
  });

  test("Rejects plaintext passwords and invalid prefixes with 400", async () => {
    const { accessToken } = await signupAndLogin(app, {
      email: "breach-invalid@example.com",
    });

    const plaintextRes = await request(app)
      .get("/api/v1/breach/range/mySecretPassword123")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(plaintextRes.status, 400);

    const nonHexRes = await request(app)
      .get("/api/v1/breach/range/zzzzz")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(nonHexRes.status, 400);

    const shortRes = await request(app)
      .get("/api/v1/breach/range/5BAA")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(shortRes.status, 400);
  });

  test("Forwards valid 5-hex prefix to HIBP with Add-Padding: true and returns 200 { range }", async () => {
    const { accessToken } = await signupAndLogin(app, {
      email: "breach-valid@example.com",
    });

    const sampleRange =
      "1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\r\n003D68EB55068C33ACE09247EE4C639306B:0";

    let capturedUrl = null;
    let capturedOptions = null;

    breachService.setFetchImpl(async (url, opts) => {
      capturedUrl = url;
      capturedOptions = opts;
      return {
        ok: true,
        status: 200,
        async text() {
          return sampleRange;
        },
      };
    });

    const res = await request(app)
      .get("/api/v1/breach/range/5baa6")
      .set("Authorization", `Bearer ${accessToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.range, sampleRange);
    assert.equal(capturedUrl, "https://api.pwnedpasswords.com/range/5BAA6");
    assert.equal(capturedOptions.headers["Add-Padding"], "true");
  });

  test("Returns 502 on upstream HTTP error and on network failure (never false-safe 200)", async () => {
    const { accessToken } = await signupAndLogin(app, {
      email: "breach-failure@example.com",
    });

    breachService.setFetchImpl(async () => ({
      ok: false,
      status: 503,
      async text() {
        return "Service Unavailable";
      },
    }));

    const upstreamErrRes = await request(app)
      .get("/api/v1/breach/range/5BAA6")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(upstreamErrRes.status, 502);

    breachService.setFetchImpl(async () => {
      throw new Error("ECONNRESET");
    });

    const networkErrRes = await request(app)
      .get("/api/v1/breach/range/5BAA6")
      .set("Authorization", `Bearer ${accessToken}`);
    assert.equal(networkErrRes.status, 502);
  });
});

describe("9. Rate Limiter Enforcement", () => {
  test("createApp({ disableRateLimit: false }) enforces auth rate limiting with 429 RATE_LIMITED", async () => {
    const limitedApp = createApp({ disableRateLimit: false });
    const testIp = "198.51.100.42";

    let lastRes = null;
    for (let i = 0; i < 31; i += 1) {
      lastRes = await request(limitedApp)
        .post("/api/v1/auth/kdf-params")
        .set("X-Forwarded-For", testIp)
        .send({ email: "ratelimit-check@example.com" });
    }

    assert.equal(lastRes.status, 429);
    assert.equal(lastRes.body.code, "RATE_LIMITED");
  });
});
