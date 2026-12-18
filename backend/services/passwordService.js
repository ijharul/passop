const { connectDB } = require("../config/db");
const AppError = require("../utils/AppError");

const serializeEntry = (doc) => ({
  id: doc.id,
  encryptedPayload: doc.encryptedPayload,
  iv: doc.iv,
  version: doc.version,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const getAllPasswords = async (userId) => {
  const db = await connectDB();
  const collection = db.collection("passwords");

  const docs = await collection
    .find({ userId })
    .sort({ updatedAt: -1 })
    .toArray();

  return { items: docs.map(serializeEntry) };
};

const createPassword = async (
  userId,
  { id, encryptedPayload, iv, version }
) => {
  const db = await connectDB();
  const collection = db.collection("passwords");

  const now = new Date();
  const doc = {
    userId,
    id,
    encryptedPayload,
    iv,
    version,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await collection.insertOne(doc);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        409,
        "ENTRY_EXISTS",
        "A vault entry with this ID already exists"
      );
    }
    throw err;
  }

  return { item: serializeEntry(doc) };
};

const updatePassword = async (
  userId,
  entryId,
  { id: bodyId, encryptedPayload, iv, version }
) => {
  if (bodyId !== undefined && bodyId !== entryId) {
    throw new AppError(
      400,
      "ENTRY_ID_MISMATCH",
      "Entry ID in body does not match route parameter"
    );
  }

  const db = await connectDB();
  const collection = db.collection("passwords");

  const updated = await collection.findOneAndUpdate(
    { userId, id: entryId },
    {
      $set: {
        encryptedPayload,
        iv,
        version,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "ENTRY_NOT_FOUND", "Vault entry not found");
  }

  return { item: serializeEntry(updated) };
};

const deletePassword = async (userId, entryId) => {
  const db = await connectDB();
  const collection = db.collection("passwords");

  const result = await collection.deleteOne({ userId, id: entryId });
  if (!result || result.deletedCount !== 1) {
    throw new AppError(404, "ENTRY_NOT_FOUND", "Vault entry not found");
  }

  return { deleted: true, id: entryId };
};

const importPasswords = async (userId, items) => {
  const dedupedById = new Map();
  for (const item of items) {
    dedupedById.set(item.id, item);
  }

  const deduped = Array.from(dedupedById.values());
  if (deduped.length === 0) {
    return { imported: 0 };
  }

  const db = await connectDB();
  const collection = db.collection("passwords");
  const now = new Date();

  const ops = deduped.map((item) => ({
    updateOne: {
      filter: { userId, id: item.id },
      update: {
        $set: {
          encryptedPayload: item.encryptedPayload,
          iv: item.iv,
          version: item.version,
          updatedAt: now,
        },
        $setOnInsert: {
          userId,
          id: item.id,
          createdAt: now,
        },
      },
      upsert: true,
    },
  }));

  await collection.bulkWrite(ops, { ordered: false });

  return { imported: deduped.length };
};

module.exports = {
  serializeEntry,
  getAllPasswords,
  createPassword,
  updatePassword,
  deletePassword,
  importPasswords,
};
