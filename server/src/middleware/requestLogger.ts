import type { RequestHandler } from "express";
import { logger } from "../utils/logger";

const MAX_PATH = 200;

/**
 * Writes one log line per finished request: method, path (no query string),
 * status, duration, request id and the user id (only when the request was
 * logged in). Never logs bodies, headers, the query, emails or tokens.
 * The health check is skipped because hosting platforms call it all the time.
 */
export function requestLogger(): RequestHandler {
  return (req, res, next) => {
    // Read the path now. Routers change req.url while they run.
    const method = req.method;
    const path = req.path.slice(0, MAX_PATH);
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      if (path === "/api/health") return;
      const durationMs = Math.round(Number(process.hrtime.bigint() - start) / 1e6);
      // authenticate stores the user in res.locals. It runs after this logger
      // starts, so the id is read here, when the response is done.
      const user = res.locals.user as { id?: unknown } | undefined;
      const userId = typeof user?.id === "number" ? user.id : undefined;
      logger.info("request", {
        method,
        path,
        status: res.statusCode,
        durationMs,
        requestId: res.locals.requestId,
        userId,
      });
    });
    next();
  };
}
