const { validateEnv } = require("./config/env");
const { connectDB, closeDB, ensureIndexes } = require("./config/db");
const { createApp } = require("./app");

const SHUTDOWN_TIMEOUT_MS = 10000;

const startServer = async () => {
  const env = validateEnv();
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(
      `VaultX API server listening on port ${env.PORT} (${env.NODE_ENV})`
    );
  });

  // Connect and ensure indexes in the background so port binding succeeds immediately on PaaS hosts
  connectDB()
    .then(() => ensureIndexes())
    .catch((err) => {
      const message = err && err.message ? err.message : "Unknown DB error";
      console.error("[db] Initial database bootstrap failed:", message);
    });

  let shuttingDown = false;

  const shutdown = (signal) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`Received ${signal}. Shutting down gracefully...`);

    const forceExitTimer = setTimeout(() => {
      console.error("Graceful shutdown timed out. Forcing exit.");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    server.close(async (closeErr) => {
      if (closeErr) {
        console.error("Error closing HTTP server:", closeErr.message);
      }
      try {
        await closeDB();
      } catch (dbErr) {
        console.error("Error closing database connection:", dbErr.message);
        process.exit(1);
      }
      process.exit(closeErr ? 1 : 0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};

startServer().catch((err) => {
  const message = err && err.message ? err.message : "Unknown startup error";
  console.error("Failed to start VaultX API server:", message);
  process.exit(1);
});
