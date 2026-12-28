import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { makeTestEnv } from "./helpers/testEnv";

describe("health", () => {
  it("returns success", async () => {
    const res = await request(createApp(makeTestEnv())).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
