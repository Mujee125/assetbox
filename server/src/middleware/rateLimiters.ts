import type { NextFunction, Request, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError } from "../utils/appError";
import { getAuthUser } from "./authenticate";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

// Shared settings. A request that ends with status 400 or higher stays counted,
// a successful one is taken back. When the limit is passed, the error goes to
// the normal error handler, so the answer looks like every other error.
const baseOptions = {
  windowMs: WINDOW_MS,
  limit: MAX_FAILED_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError("RATE_LIMITED", "Too many attempts. Please try again later."));
  },
};

// Counts failed logins per IP address. Call this inside createApp(), so every
// app (and every test) gets a fresh counter.
export function createLoginLimiter(): RequestHandler {
  return rateLimit({
    ...baseOptions,
    // Preflight requests must never use up the allowance.
    skip: (req) => req.method === "OPTIONS",
  });
}

// Counts failed change-password requests per user id. It must run after
// authenticate, because the key comes from the logged-in user.
export function createChangePasswordLimiter(): RequestHandler {
  return rateLimit({
    ...baseOptions,
    keyGenerator: (_req, res) => String(getAuthUser(res).id),
  });
}
