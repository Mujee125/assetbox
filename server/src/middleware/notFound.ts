import type { RequestHandler } from "express";
import { AppError } from "../utils/appError";

// Mounted as app.use("/api", notFound) after all routers (Express 5 style).
// The message never repeats the requested path.
export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError("NOT_FOUND", "Route not found."));
};
