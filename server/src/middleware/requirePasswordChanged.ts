import type { RequestHandler } from "express";
import { AppError } from "../utils/appError";
import { getAuthUser } from "./authenticate";

// Mounted on every router except /auth. Users who must change their password stop here.
export const requirePasswordChanged: RequestHandler = (_req, res, next) => {
  if (getAuthUser(res).mustChangePassword) {
    throw new AppError("PASSWORD_CHANGE_REQUIRED", "You must change your password before continuing.");
  }
  next();
};
