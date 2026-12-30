import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { describe, expect, it } from "vitest";
import { getApiError, GENERIC_MESSAGE, RATE_LIMITED_MESSAGE, shouldRetryRequest, UNAVAILABLE_MESSAGE } from "./apiError";

const config = { headers: {} } as InternalAxiosRequestConfig;

function httpError(status: number, data: unknown) {
  return new AxiosError("failed", "ERR_BAD_REQUEST", config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data,
  });
}

function envelope(code: string, message: string, details?: unknown) {
  return { success: false, error: { code, message, details } };
}

function noResponse(code: string) {
  return new AxiosError("failed", code, config);
}

describe("getApiError", () => {
  it("uses the server message and code for a 4xx answer", () => {
    const info = getApiError(httpError(401, envelope("UNAUTHORIZED", "Invalid email or password.")));
    expect(info).toMatchObject({ kind: "other", status: 401, code: "UNAUTHORIZED", message: "Invalid email or password." });
    expect(info.fieldErrors).toEqual({});
  });

  it("reads field errors, the first message per field wins", () => {
    const details = [
      { path: "email", message: "Invalid email." },
      { path: "email", message: "Second message." },
      { path: "password", message: "Required." },
    ];
    const info = getApiError(httpError(400, envelope("VALIDATION_ERROR", "Invalid input.", details)));
    expect(info.fieldErrors).toEqual({ email: "Invalid email.", password: "Required." });
  });

  it("ignores malformed details", () => {
    const details = [null, 5, "x", { path: 1, message: "a" }, { path: "a" }, { message: "b" }];
    expect(getApiError(httpError(400, envelope("VALIDATION_ERROR", "Invalid input.", details))).fieldErrors).toEqual({});
    expect(getApiError(httpError(400, envelope("VALIDATION_ERROR", "Invalid input.", "nope"))).fieldErrors).toEqual({});
  });

  it("does not let a field named __proto__ pollute anything", () => {
    const details = [{ path: "__proto__", message: "x" }];
    const info = getApiError(httpError(400, envelope("VALIDATION_ERROR", "Invalid input.", details)));
    expect(Object.keys(info.fieldErrors)).toEqual(["__proto__"]);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it("exposes the PASSWORD_CHANGE_REQUIRED code", () => {
    const info = getApiError(httpError(403, envelope("PASSWORD_CHANGE_REQUIRED", "Change your password first.")));
    expect(info.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  it("answers 429 with the rate limit text", () => {
    const info = getApiError(httpError(429, envelope("RATE_LIMITED", "Too many attempts. Please try again later.")));
    expect(info).toMatchObject({ kind: "rate_limited", status: 429, message: RATE_LIMITED_MESSAGE });
  });

  it("answers 503 with the waking-up text", () => {
    const info = getApiError(httpError(503, envelope("SERVICE_UNAVAILABLE", "Unavailable.")));
    expect(info).toMatchObject({ kind: "unavailable", status: 503, message: UNAVAILABLE_MESSAGE });
  });

  it.each([
    ["a timeout", "ECONNABORTED"],
    ["a network error", "ERR_NETWORK"],
  ])("treats %s as unavailable", (_name, code) => {
    const info = getApiError(noResponse(code));
    expect(info).toMatchObject({ kind: "unavailable", status: null, message: UNAVAILABLE_MESSAGE });
  });

  it("does not show a server message for a 500", () => {
    const info = getApiError(httpError(500, envelope("INTERNAL_ERROR", "boom internal detail")));
    expect(info).toMatchObject({ kind: "other", status: 500, message: GENERIC_MESSAGE });
  });

  it.each([
    ["an HTML page", "<html>bad gateway</html>"],
    ["null", null],
    ["an empty object", {}],
    ["an error that is not an object", { error: "text" }],
  ])("uses the generic text for a 4xx answer that is %s", (_name, data) => {
    expect(getApiError(httpError(404, data))).toMatchObject({ status: 404, message: GENERIC_MESSAGE });
  });

  it("uses the generic text for a cancelled request and for non-Axios errors", () => {
    expect(getApiError(noResponse("ERR_CANCELED"))).toMatchObject({ kind: "other", status: null, message: GENERIC_MESSAGE });
    for (const value of [new Error("x"), "text", null, undefined, 42]) {
      expect(getApiError(value)).toMatchObject({ kind: "other", status: null, message: GENERIC_MESSAGE });
    }
  });
});

describe("shouldRetryRequest", () => {
  it.each([400, 401, 403, 404, 409, 429])("never retries a %i answer", (status) => {
    expect(shouldRetryRequest(0, httpError(status, null))).toBe(false);
  });

  it.each([
    ["a 500", httpError(500, null)],
    ["a 503", httpError(503, null)],
    ["a timeout", noResponse("ECONNABORTED")],
  ])("retries %s once", (_name, error) => {
    expect(shouldRetryRequest(0, error)).toBe(true);
    expect(shouldRetryRequest(1, error)).toBe(false);
  });
});
