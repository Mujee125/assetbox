import express from "express";
import request from "supertest";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { errorHandler } from "../src/middleware/errorHandler";
import { notFound } from "../src/middleware/notFound";
import { AppError } from "../src/utils/appError";
import { setLogSink } from "../src/utils/logger";

let toThrow: unknown;
const logLines: string[] = [];

const app = express();
app.use(express.json({ limit: "1kb" }));
app.get("/api/boom", () => {
  throw toThrow;
});
app.get("/api/boom-async", async () => {
  throw toThrow;
});
app.post("/api/echo", (_req, res) => {
  res.json({ success: true });
});
app.use("/api", notFound);
app.use(errorHandler);

function prismaError(name: string, code?: string) {
  const error = new Error("Invalid invocation: Unique failed on a@b.com");
  error.name = name;
  if (code) (error as Error & { code?: string }).code = code;
  return error;
}

beforeEach(() => {
  logLines.length = 0;
  setLogSink((_level, line) => logLines.push(line));
});

afterEach(() => {
  setLogSink(null);
});

describe("errorHandler", () => {
  it("answers an AppError with its own code, status and details", async () => {
    toThrow = new AppError("VALIDATION_ERROR", "Bad input", [
      { field: "name" },
    ]);
    const res = await request(app).get("/api/boom");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Bad input",
        details: [{ field: "name" }],
      },
    });
  });

  it("handles errors from async handlers (Express 5)", async () => {
    toThrow = new AppError("FORBIDDEN", "No access");
    const res = await request(app).get("/api/boom-async");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it.each([
    ["P2002", 409, "CONFLICT"],
    ["P2003", 409, "CONFLICT"],
    ["P2025", 404, "NOT_FOUND"],
    ["P2034", 409, "CONFLICT"],
    ["P1001", 503, "SERVICE_UNAVAILABLE"],
    ["P1002", 503, "SERVICE_UNAVAILABLE"],
    ["P1008", 503, "SERVICE_UNAVAILABLE"],
    ["P1017", 503, "SERVICE_UNAVAILABLE"],
    ["P2024", 503, "SERVICE_UNAVAILABLE"],
    ["P2028", 503, "SERVICE_UNAVAILABLE"],
  ])(
    "maps Prisma %s to %i %s without leaking the Prisma message",
    async (code, status, errorCode) => {
      toThrow = prismaError("PrismaClientKnownRequestError", code);
      const res = await request(app).get("/api/boom");
      expect(res.status).toBe(status);
      expect(res.body.error.code).toBe(errorCode);
      expect(res.text).not.toContain("a@b.com");
    },
  );

  it("maps a Prisma initialization error to 503", async () => {
    toThrow = prismaError("PrismaClientInitializationError");
    const res = await request(app).get("/api/boom");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("maps an unknown Prisma code to 500", async () => {
    toThrow = prismaError("PrismaClientKnownRequestError", "P2000");
    const res = await request(app).get("/api/boom");
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
  });

  it("maps a Prisma validation error to 500 (it is our bug, not the user's)", async () => {
    toThrow = prismaError("PrismaClientValidationError");
    const res = await request(app).get("/api/boom");
    expect(res.status).toBe(500);
  });

  it("answers malformed JSON with 400 INVALID_JSON", async () => {
    const res = await request(app)
      .post("/api/echo")
      .set("Content-Type", "application/json")
      .send("{bad");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("answers a body over the limit with 413", async () => {
    const res = await request(app)
      .post("/api/echo")
      .send({ data: "x".repeat(2000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("hides the details of unknown errors", async () => {
    toThrow = new Error("password=hunter2 leaked");
    const res = await request(app).get("/api/boom");
    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "Something went wrong.",
    });
    expect(res.text).not.toContain("hunter2");
    expect(res.text).not.toContain("stack");
  });

  it("logs 5xx errors but not 4xx errors", async () => {
    toThrow = new AppError("NOT_FOUND", "Nothing here");
    await request(app).get("/api/boom");
    expect(logLines).toHaveLength(0);

    toThrow = new Error("broken");
    await request(app).get("/api/boom");
    expect(logLines).toHaveLength(1);
    const entry = JSON.parse(logLines[0]);
    expect(entry.level).toBe("error");
    expect(entry.path).toBe("/api/boom");
  });
});

describe("notFound", () => {
  it("answers an unknown /api route with JSON 404", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found." },
    });
  });
});
