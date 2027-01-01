import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Env } from "./config/env";
import { createAuthenticate } from "./middleware/authenticate";
import { errorHandler } from "./middleware/errorHandler";
import { noStore } from "./middleware/noStore";
import { notFound } from "./middleware/notFound";
import { createChangePasswordLimiter, createLoginLimiter } from "./middleware/rateLimiters";
import { requestId } from "./middleware/requestId";
import { requestLogger } from "./middleware/requestLogger";
import { createAuthRouter } from "./routes/auth";
import { createCategoriesRouter } from "./routes/categories";
import { createAssetsRouter } from "./routes/assets";
import { createAuthService } from "./services/authService";
import { createCategoryService } from "./services/categoryService";
import { createAssetService } from "./services/assetService";

type AppOptions = {
  // A bcrypt hash of a random string. Login compares against it when the email
  // is unknown, so unknown and known emails take the same time.
  // Required, so nobody can forget it. server.ts builds it before listening.
  dummyHash: string;
  // Request logging is off in tests so the test output stays clean.
  logRequests?: boolean;
  // Tests pass 4 to stay fast. Default: BCRYPT_ROUNDS from the settings.
  bcryptRounds?: number;
};

/**
 * Builds a fresh Express app. Tests call this for every test, so anything
 * with a counter inside (the rate limiters) starts at zero.
 */
export function createApp(env: Env, options: AppOptions) {
  const logRequests = options.logRequests ?? env.NODE_ENV !== "test";
  const bcryptRounds = options.bcryptRounds ?? env.BCRYPT_ROUNDS;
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

  const authService = createAuthService({
    secret: env.JWT_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
    bcryptRounds,
    dummyHash: options.dummyHash,
  });
  const authenticate = createAuthenticate({ secret: env.JWT_SECRET });
  // Feature routers are added here, after the body parser.
  // The /auth router uses only authenticate (login is open).
  app.use(
    "/api/auth",
    createAuthRouter({
      authService,
      authenticate,
      loginLimiter: createLoginLimiter(),
      changePasswordLimiter: createChangePasswordLimiter(),
    }),
  );
  app.use("/api/categories", createCategoriesRouter({ categoryService: createCategoryService(), authenticate }));
  app.use("/api/assets", createAssetsRouter({ assetService: createAssetService(), authenticate }));
  app.use("/api", notFound);
  app.use(errorHandler);
  return app;
}
