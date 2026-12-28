import { describe, it, expect } from "vitest";
import { AppError, ERROR_STATUS, type ErrorCode } from "../src/utils/appError";

describe("AppError", () => {
  it("maps every code to the documented HTTP status", () => {
    const expected: Record<ErrorCode, number> = {
      VALIDATION_ERROR: 400,
      INVALID_JSON: 400,
      UNAUTHORIZED: 401,
      FORBIDDEN: 403,
      PASSWORD_CHANGE_REQUIRED: 403,
      NOT_FOUND: 404,
      CONFLICT: 409,
      PAYLOAD_TOO_LARGE: 413,
      RATE_LIMITED: 429,
      INTERNAL_ERROR: 500,
      SERVICE_UNAVAILABLE: 503,
    };
    expect(ERROR_STATUS).toEqual(expected);
  });

  it("is an Error that carries code, status, message and details", () => {
    const error = new AppError("VALIDATION_ERROR", "Bad input", [
      { field: "name" },
    ]);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.status).toBe(400);
    expect(error.message).toBe("Bad input");
    expect(error.details).toEqual([{ field: "name" }]);
  });

  it("works without details", () => {
    const error = new AppError("NOT_FOUND", "Asset not found");
    expect(error.status).toBe(404);
    expect(error.details).toBeUndefined();
  });
});
