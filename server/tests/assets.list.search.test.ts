import type { Prisma, Role } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";
import { testAppOptions } from "./helpers/testApp";
import { makeTestEnv } from "./helpers/testEnv";

const env = makeTestEnv();

let app: ReturnType<typeof createApp>;
let admin: { id: number; token: string };
let employee: { id: number; token: string };
let categoryId: number;
let counter = 0;
let tagCounter = 0;

type Item = { name: string };

async function makeUser(role: Role) {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: "Test User",
      email: `assetls${counter}@test.local`,
      passwordHash: "not-a-real-hash",
      passwordChangedAt: new Date(Date.now() - 60_000),
      role,
    },
  });
  const token = signToken({ userId: user.id, secret: env.JWT_SECRET, expiresIn: "8h", now: new Date() });
  return { id: user.id, token };
}

async function makeAsset(data: Partial<Prisma.AssetUncheckedCreateInput> = {}) {
  tagCounter += 1;
  return prisma.asset.create({ data: { assetTag: `S-${tagCounter}`, name: "Thing", categoryId, ...data } });
}

function list(query: Record<string, string>, token?: string) {
  const req = request(app).get("/api/assets").query(query);
  return token ? req.set("Authorization", `Bearer ${token}`) : req;
}

function names(body: { data: Item[] }) {
  return body.data.map((item) => item.name);
}

const SPECIAL = "100%_done\\x"; // the text: 100%_done\x
const LOOKALIKE = "100Xdone";
const PLAIN = "Plain";

beforeEach(async () => {
  await resetDb();
  app = createApp(env, testAppOptions());
  admin = await makeUser("ADMIN");
  employee = await makeUser("EMPLOYEE");
  categoryId = (await prisma.category.create({ data: { name: "Laptops" } })).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/assets: % _ and backslash are plain text", () => {
  beforeEach(async () => {
    await makeAsset({ name: SPECIAL });
    await makeAsset({ name: LOOKALIKE });
    await makeAsset({ name: PLAIN });
  });

  it("q=% matches only the name with a real percent sign", async () => {
    const res = await list({ q: "%" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([SPECIAL]);
    expect(res.body.meta.total).toBe(1);
  });

  it("q=_ matches only the name with a real underscore", async () => {
    const res = await list({ q: "_" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([SPECIAL]);
  });

  it("q=backslash matches only the name with a real backslash", async () => {
    const res = await list({ q: "\\" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([SPECIAL]);
  });

  it("q=0%_d is not a wildcard pattern (it would match 100Xdone if it were)", async () => {
    const res = await list({ q: "0%_d" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([SPECIAL]);
  });

  it("q=backslash+x matches the real text \\x", async () => {
    const res = await list({ q: "\\x" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([SPECIAL]);
  });

  it("the same characters are plain text for an employee too", async () => {
    const res = await list({ q: "%" }, employee.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([SPECIAL]);
  });
});

describe("GET /api/assets: search text rules", () => {
  beforeEach(async () => {
    await makeAsset({ name: SPECIAL });
    await makeAsset({ name: LOOKALIKE });
    await makeAsset({ name: PLAIN });
  });

  it("whitespace-only q gives the same list as no q", async () => {
    const none = await list({}, admin.token);
    const spaces = await list({ q: "   " }, admin.token);
    expect(spaces.status).toBe(200);
    expect(spaces.body.meta.total).toBe(3);
    expect(names(spaces.body)).toEqual(names(none.body));
  });

  it("empty q= gives the same list as no q", async () => {
    const res = await list({ q: "" }, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(3);
  });

  it("q is trimmed before searching", async () => {
    const res = await list({ q: "  plain  " }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual([PLAIN]);
  });

  it("matches the name without caring about case", async () => {
    const res = await list({ q: "PLAIN" }, admin.token);
    expect(names(res.body)).toEqual([PLAIN]);
  });

  it("matches the asset tag without caring about case", async () => {
    await makeAsset({ assetTag: "ZZ-7001", name: "Alpha" });
    const res = await list({ q: "zz-70" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual(["Alpha"]);
  });

  it("q of 100 characters is accepted and 101 characters is a 400", async () => {
    const ok = await list({ q: "a".repeat(100) }, admin.token);
    expect(ok.status).toBe(200);
    const tooLong = await list({ q: "a".repeat(101) }, admin.token);
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("q with a control character is a 400", async () => {
    const res = await list({ q: "bad\u0007text" }, admin.token);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/assets: serial number search", () => {
  beforeEach(async () => {
    await makeAsset({ name: "Gamma", serialNumber: "SN-SECRET-1" });
  });

  it("an admin search matches the serial number", async () => {
    const res = await list({ q: "secret" }, admin.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual(["Gamma"]);
    expect(res.body.data[0].serialNumber).toBe("SN-SECRET-1");
  });

  it("an employee search does not match the serial number", async () => {
    const res = await list({ q: "secret" }, employee.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it("an employee item never carries a serial number", async () => {
    const res = await list({}, employee.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(Object.keys(res.body.data[0]).sort()).toEqual([
      "assetTag",
      "category",
      "condition",
      "id",
      "name",
      "status",
    ]);
  });
});
