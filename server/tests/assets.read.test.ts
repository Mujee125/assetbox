import type { Prisma, Role } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { createAssetSchema, updateAssetSchema } from "../src/schemas/asset";
import { createAssetService } from "../src/services/assetService";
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

async function makeUser(role: Role) {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: "Test User",
      email: `assetr${counter}@test.local`,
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
  return prisma.asset.create({ data: { assetTag: `R-${tagCounter}`, name: "Thing", categoryId, ...data } });
}

function get(id: number | string, token?: string) {
  const req = request(app).get(`/api/assets/${id}`);
  return token ? req.set("Authorization", `Bearer ${token}`) : req;
}

const ADMIN_KEYS = [
  "assetTag",
  "category",
  "condition",
  "id",
  "name",
  "purchaseDate",
  "purchasePrice",
  "serialNumber",
  "status",
];
const EMPLOYEE_KEYS = ["assetTag", "category", "condition", "id", "name", "status"];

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

describe("GET /api/assets/:id: admin", () => {
  it("sees every field, with the price as a two-decimal string and the date as YYYY-MM-DD", async () => {
    const asset = await makeAsset({
      serialNumber: "SN-ADMIN",
      purchaseDate: new Date("2020-01-15T00:00:00Z"),
      purchasePrice: "10.5",
      condition: "FAIR",
    });
    const res = await get(asset.id, admin.token);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(ADMIN_KEYS);
    expect(res.body.data).toEqual({
      id: asset.id,
      assetTag: asset.assetTag,
      name: "Thing",
      serialNumber: "SN-ADMIN",
      category: { id: categoryId, name: "Laptops" },
      purchaseDate: "2020-01-15",
      purchasePrice: "10.50",
      status: "AVAILABLE",
      condition: "FAIR",
    });
  });

  it("gets null for empty optional fields", async () => {
    const asset = await makeAsset();
    const res = await get(asset.id, admin.token);
    expect(res.body.data).toMatchObject({ serialNumber: null, purchaseDate: null, purchasePrice: null });
  });

  it.each(["AVAILABLE", "CHECKED_OUT", "UNDER_REPAIR", "RETIRED"] as const)("sees a %s asset", async (status) => {
    const asset = await makeAsset({ status });
    const res = await get(asset.id, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(status);
  });

  it("gets 404 for a deleted asset", async () => {
    const asset = await makeAsset({ isDeleted: true });
    const res = await get(asset.id, admin.token);
    expect(res.status).toBe(404);
  });

  it("gets 404 for an unknown id", async () => {
    const res = await get(999999, admin.token);
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: "NOT_FOUND", message: "Asset not found." });
  });

  it.each(["abc", "0", "1e3", "-1", "007"])("is 400 for the id %s", async (id) => {
    const res = await get(id, admin.token);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/assets/:id: employee", () => {
  it("sees only id, name, assetTag, category, status and condition", async () => {
    const asset = await makeAsset({
      serialNumber: "SN-SECRET",
      purchaseDate: new Date("2020-01-15T00:00:00Z"),
      purchasePrice: "777.77",
    });
    const res = await get(asset.id, employee.token);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(EMPLOYEE_KEYS);
    expect(res.body.data).toEqual({
      id: asset.id,
      name: "Thing",
      assetTag: asset.assetTag,
      category: { id: categoryId, name: "Laptops" },
      status: "AVAILABLE",
      condition: "GOOD",
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain("SN-SECRET");
    expect(text).not.toContain("777.77");
    expect(text).not.toContain("2020-01-15");
  });

  it.each(["AVAILABLE", "CHECKED_OUT", "UNDER_REPAIR"] as const)("sees a %s asset", async (status) => {
    const asset = await makeAsset({ status });
    const res = await get(asset.id, employee.token);
    expect(res.status).toBe(200);
  });

  it("gets 404 for a RETIRED asset, with the same answer as for an unknown id", async () => {
    const retired = await makeAsset({ status: "RETIRED" });
    const hidden = await get(retired.id, employee.token);
    const unknown = await get(999999, employee.token);
    expect(hidden.status).toBe(404);
    expect(hidden.body).toEqual(unknown.body);
  });

  it("gets 404 for a deleted asset", async () => {
    const asset = await makeAsset({ isDeleted: true });
    const res = await get(asset.id, employee.token);
    expect(res.status).toBe(404);
  });

  it("gets 404 for an asset that is both deleted and RETIRED", async () => {
    const asset = await makeAsset({ isDeleted: true, status: "RETIRED" });
    const res = await get(asset.id, employee.token);
    expect(res.status).toBe(404);
  });

  it.each(["abc", "0", "1e3"])("is 400 for the id %s", async (id) => {
    const res = await get(id, employee.token);
    expect(res.status).toBe(400);
  });
});

describe("assets: employee writes and missing token", () => {
  it("gives an employee 403 on create, update and delete, even with a bad body, and changes nothing", async () => {
    const asset = await makeAsset();
    const auth = { Authorization: `Bearer ${employee.token}` };
    const good = { name: "Hacked", categoryId };
    const calls = [
      request(app).post("/api/assets").set(auth).send(good),
      request(app).post("/api/assets").set(auth).send({ nope: 1 }),
      request(app).put(`/api/assets/${asset.id}`).set(auth).send({ name: "Hacked" }),
      request(app).put(`/api/assets/${asset.id}`).set(auth).send({}),
      request(app).delete(`/api/assets/${asset.id}`).set(auth),
    ];
    const results = await Promise.all(calls);
    expect(results.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
    expect(await prisma.asset.count()).toBe(1);
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row).toMatchObject({ name: "Thing", isDeleted: false });
  });

  it("gives 401 without a token on every asset route", async () => {
    const asset = await makeAsset();
    const results = await Promise.all([
      request(app).post("/api/assets").send({ name: "X", categoryId }),
      get(asset.id),
      request(app).put(`/api/assets/${asset.id}`).send({ name: "X" }),
      request(app).delete(`/api/assets/${asset.id}`),
    ]);
    expect(results.map((r) => r.status)).toEqual([401, 401, 401, 401]);
  });
});

describe("timezone: this run must really use the zone it claims", () => {
  it("runs in the zone given by the TZ variable, when one is set", () => {
    const wanted = process.env.TZ;
    if (!wanted) return;
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(wanted);
  });
});

describe("timezone: purchase date round trip", () => {
  it.each(["2020-01-15", "2019-12-31", "2020-01-01", "2024-02-29", "2000-01-01"])(
    "stores %s and reads it back unchanged",
    async (date) => {
      const created = await request(app)
        .post("/api/assets")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ name: "Dated", categoryId, purchaseDate: date });
      expect(created.status).toBe(201);
      expect(created.body.data.purchaseDate).toBe(date);
      const read = await get(created.body.data.id, admin.token);
      expect(read.body.data.purchaseDate).toBe(date);
      const row = await prisma.asset.findUniqueOrThrow({ where: { id: created.body.data.id } });
      expect(row.purchaseDate?.toISOString()).toBe(`${date}T00:00:00.000Z`);
    },
  );
});

describe("timezone: 'not in the future' around PKT midnight", () => {
  const service = createAssetService();
  const build = (purchaseDate: string) => createAssetSchema.parse({ name: "Edge", categoryId, purchaseDate });
  const futureError = {
    code: "VALIDATION_ERROR",
    details: [{ path: "purchaseDate", message: "Cannot be in the future." }],
  };

  // 2026-01-01 18:59:59 UTC is 23:59:59 PKT, so PKT today is still 2026-01-01.
  const beforeMidnight = new Date("2026-01-01T18:59:59Z");
  // One second later it is 00:00:00 PKT on 2026-01-02.
  const afterMidnight = new Date("2026-01-01T19:00:00Z");

  it("accepts the PKT date of today just before PKT midnight", async () => {
    const result = await service.create(build("2026-01-01"), admin.id, beforeMidnight);
    expect(result.purchaseDate).toBe("2026-01-01");
  });

  it("rejects the next day just before PKT midnight", async () => {
    await expect(service.create(build("2026-01-02"), admin.id, beforeMidnight)).rejects.toMatchObject(futureError);
    expect(await prisma.asset.count()).toBe(0);
  });

  it("accepts the new PKT day right after PKT midnight", async () => {
    const result = await service.create(build("2026-01-02"), admin.id, afterMidnight);
    expect(result.purchaseDate).toBe("2026-01-02");
  });

  it("still rejects the day after that", async () => {
    await expect(service.create(build("2026-01-03"), admin.id, afterMidnight)).rejects.toMatchObject(futureError);
  });

  it("applies the same rule on update", async () => {
    const asset = await makeAsset();
    const input = (date: string) => updateAssetSchema.parse({ purchaseDate: date });
    await expect(service.update(asset.id, input("2026-01-02"), beforeMidnight)).rejects.toMatchObject(futureError);
    const ok = await service.update(asset.id, input("2026-01-02"), afterMidnight);
    expect(ok.purchaseDate).toBe("2026-01-02");
  });
});
