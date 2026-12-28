import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { errorHandler } from "../src/middleware/errorHandler";
import { requestId } from "../src/middleware/requestId";
import { getValidated, validateParams, validateQuery } from "../src/middleware/validate";
import { idParams, paginationSchema } from "../src/schemas/common";
import { AppError } from "../src/utils/appError";
import { setLogSink } from "../src/utils/logger";

function makeApp() {
  const app = express();
  app.use(requestId);
  app.get("/boom", () => {
    throw new Error("secret internal detail");
  });
  app.get("/down", () => {
    throw Object.assign(new Error("db is away"), { name: "PrismaClientInitializationError" });
  });
  app.get("/missing", () => {
    throw new AppError("NOT_FOUND", "Nope.");
  });
  app.get("/list", validateQuery(paginationSchema), (_req, res) => res.json(getValidated(res, "query")));
  app.get("/items/:id", validateParams(idParams), (_req, res) => res.json(getValidated(res, "params")));
  app.get("/items/:id/:extra", validateParams(idParams), (_req, res) => res.json(getValidated(res, "params")));
  app.use(errorHandler);
  return app;
}

beforeEach(() => setLogSink(() => {}));
afterEach(() => setLogSink(null));

describe("requestId in server errors", () => {
  it("puts the request id in a 500 body, equal to the X-Request-Id header", async () => {
    const res = await request(makeApp()).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("sends no stack trace and no internal message", async () => {
    const res = await request(makeApp()).get("/boom");
    const text = JSON.stringify(res.body);
    expect(text).not.toContain("secret internal detail");
    expect(text).not.toContain("stack");
    expect(text).not.toContain(" at ");
  });

  it("also puts it in a 503 body", async () => {
    const res = await request(makeApp()).get("/down");
    expect(res.status).toBe(503);
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
  });

  it("does not add it to client errors", async () => {
    const res = await request(makeApp()).get("/missing");
    expect(res.status).toBe(404);
    expect(res.body.error.requestId).toBeUndefined();
  });
});

describe("strict query and params", () => {
  it.each(["foo=1", "page=1&foo=2", "foo=", "page[a]=1", "PAGE=1"])("rejects the unknown key in ?%s", async (query) => {
    const res = await request(makeApp()).get(`/list?${query}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("still accepts the known keys and the defaults", async () => {
    expect((await request(makeApp()).get("/list?page=2&pageSize=5")).body).toEqual({ page: 2, pageSize: 5 });
    expect((await request(makeApp()).get("/list")).body).toEqual({ page: 1, pageSize: 10 });
  });

  it("rejects an unexpected URL parameter", async () => {
    const res = await request(makeApp()).get("/items/1/other");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("still accepts a normal id", async () => {
    const res = await request(makeApp()).get("/items/7");
    expect(res.body).toEqual({ id: 7 });
  });
});
