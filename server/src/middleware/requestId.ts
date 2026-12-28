import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

/**
 * Gives every request its own id. We always make a new one and never trust
 * an id sent by the client, so nobody can fake ids in our logs.
 */
export const requestId: RequestHandler = (_req, res, next) => {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
};
