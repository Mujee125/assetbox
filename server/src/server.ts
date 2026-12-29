import { createApp } from "./app";
import { loadEnv } from "./config/env";
import { prisma } from "./db/prisma";
import { errorFields, logger } from "./utils/logger";
import { createDummyHash } from "./utils/password";
import { createShutdown } from "./utils/shutdown";

// loadEnv() stops the process with a clear message if the settings are wrong.
const env = loadEnv();

// After one of these the program state is unknown, so the safe choice is to stop.
// The host (Render) starts a fresh process.
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", errorFields(error));
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled rejection", errorFields(reason));
  process.exit(1);
});

async function start() {
  // Built before the server listens, so no login can arrive without it.
  const dummyHash = await createDummyHash(env.BCRYPT_ROUNDS);
  const app = createApp(env, { dummyHash });

  // No host is passed, so the server listens on all interfaces (Render needs that).
  // Express 5 gives listen errors (like "port already in use") to the callback.
  const server = app.listen(env.PORT, (error?: Error) => {
    if (error) {
      logger.error("Could not start the server", { reason: error.message.slice(0, 200) });
      process.exit(1);
    }
    logger.info("API listening", { port: env.PORT });
  });

  // Render's proxy keeps connections open for 60 s. Ours must stay open longer,
  // or the proxy can send a request into a connection we just closed.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  // Resources to close after the HTTP server, in order. The database is first.
  // Added later: the cron job and the mail transport (Sprint 3).
  const shutdown = createShutdown({
    server,
    closers: [{ name: "database", close: () => prisma.$disconnect() }],
    exit: (code) => process.exit(code),
  });
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

start().catch((error: unknown) => {
  logger.error("Could not start the server", errorFields(error));
  process.exit(1);
});
