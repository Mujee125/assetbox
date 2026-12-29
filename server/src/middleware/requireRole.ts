import type { Role } from "@prisma/client";
import type { RequestHandler } from "express";
import { AppError } from "../utils/appError";
import { getAuthUser } from "./authenticate";

// The role comes from the database row loaded by authenticate, never from the token.
export function requireRole(...allowed: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!allowed.includes(getAuthUser(res).role)) {
      throw new AppError("FORBIDDEN", "You do not have permission to do this.");
    }
    next();
  };
}
