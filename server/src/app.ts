import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { noStore } from "./middleware/noStore";
import { notFound } from "./middleware/notFound";
import { requestId } from "./middleware/requestId";
import { requestLogger } from "./middleware/requestLogger";

type AppOptions = {
  // Request logging is off in tests so the test output stays clean.
  logRequests?: boolean;
};

/**
 * Builds a fresh Express app. Tests call this for every test, so anything
 * with a counter inside (rate limiters, added on Day 3) starts at zero.
 */
export function createApp(env: Env, options: AppOptions = {}) {
  const logRequests = options.logRequests ?? env.NODE_ENV !== "test";
  const app = express();

  app.disable("x-powered-by");
  // One proxy in front (Render). This makes req.ip the real client address.
  app.set("trust proxy", 1);

  app.use(requestId);
  if (logRequests) app.use(requestLogger());
  app.use(helmet());
  // Before CORS, so even preflight answers carry no-store.
  app.use("/api", noStore);
  app.use(
    cors({
      origin: env.CLIENT_URL,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type"],
      credentials: false,
      maxAge: 600,
      optionsSuccessStatus: 204,
    }),
  );
  app.use(express.json({ limit: "10kb" }));

  // Does not touch the database, so a green check does not prove the DB works.
  app.get("/api/health", (_req, res) => {
    res.json({ success: true });
  });

  // Feature routers are added here, after the body parser.

  app.use("/api", notFound);
  app.use(errorHandler);

  return app;
}
