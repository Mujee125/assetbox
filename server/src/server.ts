import { app } from "./app";
import { loadEnv } from "./config/env";
import { logger } from "./utils/logger";

// loadEnv() stops the process with a clear message if the settings are wrong.
const env = loadEnv();

app.listen(env.PORT, () => {
  logger.info("API listening", { port: env.PORT });
});
