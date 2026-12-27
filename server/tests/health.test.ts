import request from "supertest";
import { describe, it, expect } from "vitest";
import { app } from "../src/app";

describe("health", () => {
  it("returns success", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
