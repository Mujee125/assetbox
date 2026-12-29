import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { setLogSink } from "../src/utils/logger";
import { makeTestEnv, TEST_CLIENT_URL } from "./helpers/testEnv";
import { testAppOptions } from "./helpers/testApp";

let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp(makeTestEnv(), testAppOptions());
});

afterEach(() => setLogSink(null));

// Collects log output. It works whether the sink receives a line or an object.
function captureLogs() {
  const lines: string[] = [];
  setLogSink((...args: unknown[]) => {
    lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  });
  return lines;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("headers", () => {
  it.each([
    ["a normal answer", () => request(app).get("/api/health")],
    ["a 404 answer", () => request(app).get("/api/nothing-here")],
    ["a preflight answer", () => request(app).options("/api/health").set("Origin", TEST_CLIENT_URL).set("Access-Control-Request-Method", "GET")],
  ])("%s has Cache-Control: no-store", async (_name, send) => {
    const res = await send();
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("does not send X-Powered-By", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("sends helmet headers", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
});

describe("request id", () => {
  it("sends a new X-Request-Id on every answer", async () => {
    const first = await request(app).get("/api/health");
    const second = await request(app).get("/api/health");
    expect(first.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.headers["x-request-id"]).not.toBe(first.headers["x-request-id"]);
  });

  it("ignores an id sent by the client", async () => {
    const res = await request(app).get("/api/health").set("X-Request-Id", "fake-id");
    expect(res.headers["x-request-id"]).not.toBe("fake-id");
  });
});

describe("unknown routes", () => {
  it("answers 404 JSON for an unknown /api route", async () => {
    const res = await request(app).get("/api/nothing-here");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("answers 404 for an unknown POST route", async () => {
    const res = await request(app).post("/api/nothing-here").send({ a: 1 });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("answers 404 outside /api", async () => {
    const res = await request(app).get("/nothing-here");
    expect(res.status).toBe(404);
  });
});

describe("body parsing", () => {
  it("answers 400 INVALID_JSON for malformed JSON", async () => {
    const res = await request(app)
      .post("/api/nothing-here")
      .set("Content-Type", "application/json")
      .send("{ not json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("answers 413 for a body over 10 kb", async () => {
    const res = await request(app).post("/api/nothing-here").send({ a: "x".repeat(11000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});

describe("CORS", () => {
  it("answers a preflight with 204 and the exact rules", async () => {
    const res = await request(app)
      .options("/api/health")
      .set("Origin", TEST_CLIENT_URL)
      .set("Access-Control-Request-Method", "PATCH")
      .set("Access-Control-Request-Headers", "authorization,content-type");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(TEST_CLIENT_URL);
    expect(res.headers["access-control-allow-methods"]).toBe("GET,POST,PUT,PATCH,DELETE,OPTIONS");
    expect(res.headers["access-control-allow-headers"]?.toLowerCase()).toBe("authorization,content-type");
    expect(res.headers["access-control-max-age"]).toBe("600");
    expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  it("never allows another origin and never uses *", async () => {
    const res = await request(app).get("/api/health").set("Origin", "https://evil.example");
    const allowed = res.headers["access-control-allow-origin"];
    expect(allowed).not.toBe("*");
    expect(allowed).not.toBe("https://evil.example");
  });
});

describe("request logger", () => {
  it("is silent in tests by default", async () => {
    const lines = captureLogs();
    await request(app).get("/api/nothing-here");
    await wait(30);
    expect(lines).toHaveLength(0);
  });

  it("logs method, path without the query, status and request id", async () => {
    const lines = captureLogs();
    const loud = createApp(makeTestEnv(), testAppOptions({ logRequests: true }));
    const res = await request(loud).get("/api/nothing-here?token=SECRETQUERY");
    await wait(30);
    const all = lines.join("\n");
    expect(all).toContain('"method":"GET"');
    expect(all).toContain('"path":"/api/nothing-here"');
    expect(all).toContain('"status":404');
    expect(all).toContain(res.headers["x-request-id"]);
    expect(all).not.toContain("SECRETQUERY");
  });

  it("does not log the health check", async () => {
    const lines = captureLogs();
    const loud = createApp(makeTestEnv(), testAppOptions({ logRequests: true }));
    await request(loud).get("/api/health");
    await wait(30);
    expect(lines.join("\n")).not.toContain("/api/health");
  });
});
