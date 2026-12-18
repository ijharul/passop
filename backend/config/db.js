const { MongoClient, ObjectId } = require("mongodb");
const { getEnv } = require("./env");

let customDbProvider = null;
let client = null;
let connectionPromise = null;

const setDbProvider = (fn) => {
  customDbProvider = fn || null;
};

const connectDB = async () => {
  if (customDbProvider) {
    return await customDbProvider();
  }

  if (!connectionPromise) {
    const { MONGO_URI } = getEnv();
    if (!MONGO_URI) {
      throw new Error("MONGO_URI environment variable is required");
    }

    const mongoClient = new MongoClient(MONGO_URI, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    connectionPromise = mongoClient
      .connect()
      .then(() => {
        client = mongoClient;
        return mongoClient.db();
      })
      .catch((err) => {
        connectionPromise = null;
        client = null;
        return mongoClient
          .close()
          .catch(() => {})
          .then(() => {
            throw err;
          });
      });
  }

  return connectionPromise;
};

const closeDB = async () => {
  connectionPromise = null;
  if (client) {
    const activeClient = client;
    client = null;
    await activeClient.close();
  }
};

const ensureIndexes = async () => {
  const db = await connectDB();
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex({ resetTokenHash: 1 }, { sparse: true }),
    db
      .collection("passwords")
      .createIndex({ userId: 1, id: 1 }, { unique: true }),
    db.collection("passwords").createIndex({ userId: 1, updatedAt: -1 }),
  ]);
};

const findUserById = async (usersCollection, id) => {
  if (typeof id !== "string" || !id) {
    return null;
  }

  if (ObjectId.isValid(id) && String(new ObjectId(id)) === id) {
    const user = await usersCollection.findOne({ _id: new ObjectId(id) });
    if (user) {
      return user;
    }
  }

  return usersCollection.findOne({ _id: id });
};

module.exports = {
  connectDB,
  closeDB,
  ensureIndexes,
  setDbProvider,
  findUserById,
};
