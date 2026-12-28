import type { ErrorRequestHandler } from "express";
import { AppError, ERROR_STATUS, type ErrorCode } from "../utils/appError";
import { errorFields, logger } from "../utils/logger";

type Mapped = { code: ErrorCode; message: string; details?: unknown };

// Prisma codes that mean "the database is not reachable or is overloaded".
const CONNECTION_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028"]);

const UNAVAILABLE: Mapped = {
  code: "SERVICE_UNAVAILABLE",
  message: "The service is temporarily unavailable. Please try again in a moment.",
};

function readString(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const found = (value as Record<string, unknown>)[key];
  return typeof found === "string" ? found : undefined;
}

// Prisma errors are recognised by name and code, so no import is needed.
function mapPrismaError(error: unknown): Mapped | null {
  const name = readString(error, "name");

  // Prisma could not even connect (for example Neon is waking up).
  if (name === "PrismaClientInitializationError") return UNAVAILABLE;

  if (name === "PrismaClientKnownRequestError") {
    const code = readString(error, "code") ?? "";
    if (CONNECTION_CODES.has(code)) return UNAVAILABLE;
    if (code === "P2002") return { code: "CONFLICT", message: "This value already exists." };
    if (code === "P2003") return { code: "CONFLICT", message: "This record is linked to other data." };
    if (code === "P2025") return { code: "NOT_FOUND", message: "Record not found." };
    if (code === "P2034") {
      return { code: "CONFLICT", message: "The data changed at the same time. Please try again." };
    }
  }
  return null;
}

// express.json() errors carry a "type" text.
function mapBodyParserError(error: unknown): Mapped | null {
  const type = readString(error, "type");
  if (type === "entity.parse.failed") {
    return { code: "INVALID_JSON", message: "The request body is not valid JSON." };
  }
  if (type === "entity.too.large") {
    return { code: "PAYLOAD_TOO_LARGE", message: "The request body is too large." };
  }
  if (type !== undefined) {
    return { code: "VALIDATION_ERROR", message: "The request could not be read." };
  }
  return null;
}

function mapError(error: unknown): Mapped {
  if (error instanceof AppError) {
    return { code: error.code, message: error.message, details: error.details };
  }
  return (
    mapPrismaError(error) ??
    mapBodyParserError(error) ?? { code: "INTERNAL_ERROR", message: "Something went wrong." }
  );
}

// Express recognises an error handler by its four parameters.
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const mapped = mapError(error);
  const status = ERROR_STATUS[mapped.code];
  const requestId = typeof res.locals.requestId === "string" ? res.locals.requestId : undefined;

  if (status >= 500) {
    logger.error("request failed", {
      method: req.method,
      path: req.baseUrl + req.path,
      requestId,
      ...errorFields(error),
    });
  }

  res.status(status).json({
    success: false,
    error: {
      code: mapped.code,
      message: mapped.message,
      ...(mapped.details !== undefined ? { details: mapped.details } : {}),
      // Server errors carry the request id, so a user can quote it and we can find the log line.
      ...(status >= 500 && requestId ? { requestId } : {}),
    },
  });
};
