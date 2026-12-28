import type { RequestHandler, Response } from "express";
import type { ZodError, ZodType } from "zod";
import { AppError } from "../utils/appError";

const MAX_DETAILS = 20;

// Only the field name and our message go to the client, never the value that was sent.
function toDetails(error: ZodError) {
  return error.issues.slice(0, MAX_DETAILS).map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
}

function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError("VALIDATION_ERROR", "Invalid request.", toDetails(result.error));
  }
  return result.data;
}

type Validated = { query?: unknown; params?: unknown };

function store(res: Response, key: keyof Validated, value: unknown): void {
  const current = (res.locals.validated ?? {}) as Validated;
  res.locals.validated = { ...current, [key]: value };
}

/** Body must be a JSON object. The checked data replaces req.body (unknown fields are removed). */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    // No body, or a wrong Content-Type, leaves req.body undefined in Express 5.
    if (typeof req.body !== "object" || req.body === null || Array.isArray(req.body)) {
      throw new AppError("VALIDATION_ERROR", "Request body must be a JSON object.");
    }
    req.body = parse(schema, req.body);
    next();
  };
}

/** Express 5 req.query is read-only, so the checked data goes to res.locals.validated.query. */
export function validateQuery<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    store(res, "query", parse(schema, req.query));
    next();
  };
}

export function validateParams<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    store(res, "params", parse(schema, req.params));
    next();
  };
}

/** Read the checked query or params inside a route. Forgetting the middleware gives a 500, which tests will catch. */
export function getValidated<T>(res: Response, key: "query" | "params"): T {
  const value = (res.locals.validated as Validated | undefined)?.[key];
  if (value === undefined) {
    throw new Error(`Route did not validate ${key}`);
  }
  return value as T;
}
