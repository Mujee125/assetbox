import { createApp } from "./app";
import { loadEnv } from "./config/env";
import { logger } from "./utils/logger";

// loadEnv() stops the process with a clear message if the settings are wrong.
const env = loadEnv();
const app = createApp(env);

// No host is passed, so the server listens on all interfaces (Render needs that).
// Express 5 gives listen errors (like "port already in use") to the callback.
app.listen(env.PORT, (error?: Error) => {
  if (error) {
    logger.error("Could not start the server", { reason: error.message.slice(0, 200) });
    process.exit(1);
  }
  logger.info("API listening", { port: env.PORT });
});
