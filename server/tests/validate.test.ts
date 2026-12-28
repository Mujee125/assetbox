import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { errorHandler } from "../src/middleware/errorHandler";
import { getValidated, validateBody, validateParams, validateQuery } from "../src/middleware/validate";
import { idParams, paginationSchema, text } from "../src/schemas/common";
import { setLogSink } from "../src/utils/logger";

const manyFields = z.object(
  Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`f${i}`, z.string()])),
);

function makeApp() {
  const app = express();
  app.use(express.json({ limit: "100kb" }));

  app.post(
    "/body",
    validateBody(z.object({ name: text(10) })),
    (req, res) => res.json({ body: req.body }),
  );
  app.post("/many", validateBody(manyFields), (_req, res) => res.json({ ok: true }));
  app.get("/query", validateQuery(paginationSchema), (_req, res) => res.json(getValidated(res, "query")));
  app.get("/items/:id", validateParams(idParams), (_req, res) => res.json(getValidated(res, "params")));
  app.get("/forgot", (_req, res) => res.json(getValidated(res, "query")));

  app.use(errorHandler);
  return app;
}

// If the error envelope looks different, change only this line.
const errorOf = (res: request.Response) => res.body.error;

afterEach(() => setLogSink(null));

describe("validateBody", () => {
  it("replaces req.body with the checked data (trimmed, unknown fields removed)", async () => {
    const res = await request(makeApp()).post("/body").send({ name: "  Laptop  ", extra: "hack" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ body: { name: "Laptop" } });
  });

  it("returns 400 VALIDATION_ERROR with the field name", async () => {
    const res = await request(makeApp()).post("/body").send({ name: "" });
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe("VALIDATION_ERROR");
    expect(errorOf(res).details[0].path).toBe("name");
  });

  it("returns 400 when there is no body", async () => {
    const res = await request(makeApp()).post("/body");
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 for a wrong Content-Type", async () => {
    const res = await request(makeApp()).post("/body").set("Content-Type", "text/plain").send("hello");
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 when the body is a JSON array", async () => {
    const res = await request(makeApp()).post("/body").send([1, 2]);
    expect(res.status).toBe(400);
  });

  it("never sends the rejected value back to the client", async () => {
    const res = await request(makeApp()).post("/body").send({ name: "SECRETVALUE_ABC" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("SECRETVALUE_ABC");
  });

  it("limits the number of error details to 20", async () => {
    const res = await request(makeApp()).post("/many").send({});
    expect(res.status).toBe(400);
    expect(errorOf(res).details).toHaveLength(20);
  });
});

describe("validateQuery", () => {
  it("uses defaults when the query is empty", async () => {
    const res = await request(makeApp()).get("/query");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ page: 1, pageSize: 10 });
  });

  it("turns valid values into numbers", async () => {
    const res = await request(makeApp()).get("/query?page=2&pageSize=50");
    expect(res.body).toEqual({ page: 2, pageSize: 50 });
  });

  it.each([
    "page=1&page=2",
    "pageSize=51",
    "page=10001",
    "page=0",
    "page=abc",
    "page=-1",
  ])("rejects ?%s", async (query) => {
    const res = await request(makeApp()).get(`/query?${query}`);
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe("VALIDATION_ERROR");
  });
});

describe("validateParams", () => {
  it("turns a valid id into a number", async () => {
    const res = await request(makeApp()).get("/items/42");
    expect(res.body).toEqual({ id: 42 });
  });

  it("accepts the largest id", async () => {
    const res = await request(makeApp()).get("/items/2147483647");
    expect(res.body).toEqual({ id: 2147483647 });
  });

  it.each(["0", "-1", "abc", "1.5", "2147483648", "007", "1e3"])("rejects id %s", async (id) => {
    const res = await request(makeApp()).get(`/items/${id}`);
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe("VALIDATION_ERROR");
  });
});

describe("getValidated", () => {
  it("gives a 500 when the route forgot the validate middleware", async () => {
    setLogSink(() => {});
    const res = await request(makeApp()).get("/forgot");
    expect(res.status).toBe(500);
    expect(errorOf(res).code).toBe("INTERNAL_ERROR");
  });
});
