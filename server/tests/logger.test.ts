import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  logger,
  errorFields,
  setLogSink,
  type LogLevel,
} from "../src/utils/logger";

const captured: { level: LogLevel; line: string }[] = [];

beforeEach(() => {
  setLogSink((level, line) => captured.push({ level, line }));
});

afterEach(() => {
  setLogSink(null);
  captured.length = 0;
});

describe("logger", () => {
  it("writes one JSON line with level, message and fields", () => {
    logger.info("request", { method: "GET", status: 200 });
    expect(captured).toHaveLength(1);
    const entry = JSON.parse(captured[0].line);
    expect(entry.level).toBe("info");
    expect(entry.msg).toBe("request");
    expect(entry.method).toBe("GET");
    expect(entry.status).toBe(200);
    expect(typeof entry.time).toBe("string");
  });

  it("sends error logs with level error", () => {
    logger.error("boom");
    expect(captured[0].level).toBe("error");
  });

  it("redacts sensitive keys whatever their case", () => {
    logger.info("login", {
      Email: "a@b.com",
      PASSWORD: "secret-value",
      token: "abc",
      userId: 5,
    });
    const entry = JSON.parse(captured[0].line);
    expect(entry.Email).toBe("[redacted]");
    expect(entry.PASSWORD).toBe("[redacted]");
    expect(entry.token).toBe("[redacted]");
    expect(entry.userId).toBe(5);
    expect(captured[0].line).not.toContain("a@b.com");
    expect(captured[0].line).not.toContain("secret-value");
  });

  it("does not let fields overwrite time, level or msg", () => {
    logger.info("real", { level: "error", msg: "fake", time: "yesterday" });
    const entry = JSON.parse(captured[0].line);
    expect(entry.level).toBe("info");
    expect(entry.msg).toBe("real");
    expect(entry.time).not.toBe("yesterday");
  });

  it("does not throw when fields cannot be serialized", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => logger.info("oops", { circular })).not.toThrow();
    expect(JSON.parse(captured[0].line).logError).toBeDefined();
  });

  it("logs only name and code for Prisma errors, but the message for others", () => {
    class PrismaClientKnownRequestError extends Error {
      code = "P2002";
      constructor(message: string) {
        super(message);
        this.name = "PrismaClientKnownRequestError";
      }
    }
    const prismaFields = errorFields(
      new PrismaClientKnownRequestError("Unique failed on a@b.com"),
    );
    expect(prismaFields).toEqual({
      errorName: "PrismaClientKnownRequestError",
      errorCode: "P2002",
    });

    const normalFields = errorFields(new Error("plain failure"));
    expect(normalFields).toEqual({
      errorName: "Error",
      errorMessage: "plain failure",
    });
  });
});
