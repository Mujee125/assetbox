import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { emailSchema, normalizeEmail } from "../src/schemas/email";
import { escapeLike } from "../src/utils/escapeLike";
import { pageMeta, sendSuccess } from "../src/utils/response";

function makeApp() {
  const app = express();
  app.get("/plain", (_req, res) => sendSuccess(res, { id: 1 }));
  app.get("/created", (_req, res) => sendSuccess(res, [1, 2], { status: 201, meta: pageMeta(2, 10, 25) }));
  app.get("/nothing", (_req, res) => sendSuccess(res, undefined));
  return app;
}

describe("sendSuccess", () => {
  it("sends { success, data } with status 200 and no meta by default", async () => {
    const res = await request(makeApp()).get("/plain");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { id: 1 } });
  });

  it("supports a custom status and meta", async () => {
    const res = await request(makeApp()).get("/created");
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ success: true, data: [1, 2], meta: { page: 2, pageSize: 10, total: 25 } });
  });

  it("keeps the data key (as null) when there is no data", async () => {
    const res = await request(makeApp()).get("/nothing");
    expect(res.body).toEqual({ success: true, data: null });
  });
});

describe("escapeLike", () => {
  it.each([
    ["50%", "50\\%"],
    ["a_b", "a\\_b"],
    ["back\\slash", "back\\\\slash"],
    ["%_\\", "\\%\\_\\\\"],
    ["plain text", "plain text"],
    ["", ""],
  ])("turns %j into %j", (input, expected) => {
    expect(escapeLike(input)).toBe(expected);
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Admin@AssetBox.LOCAL \n")).toBe("admin@assetbox.local");
  });

  it("does not depend on the computer's language (Turkish dotted I)", () => {
    expect(normalizeEmail("I@EXAMPLE.COM")).toBe("i@example.com");
  });
});

describe("emailSchema", () => {
  it("accepts the seed addresses and normalizes them", () => {
    expect(emailSchema.parse("admin@assetbox.local")).toBe("admin@assetbox.local");
    expect(emailSchema.parse("  Employee@AssetBox.Local ")).toBe("employee@assetbox.local");
  });

  it.each([
    "",
    "   ",
    "not-an-email",
    "a@b",
    "user@@example.com",
    "a b@example.com",
    "user@example.com\u0000",
    `${"a".repeat(250)}@example.com`,
  ])("rejects %j", (value) => {
    expect(emailSchema.safeParse(value).success).toBe(false);
  });

  it("rejects values that are not text", () => {
    expect(emailSchema.safeParse(123).success).toBe(false);
    expect(emailSchema.safeParse(null).success).toBe(false);
    expect(emailSchema.safeParse(["a@b.com"]).success).toBe(false);
  });
});
