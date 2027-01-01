import type { Prisma, Role } from "@prisma/client";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";
import { testAppOptions } from "./helpers/testApp";
import { makeTestEnv } from "./helpers/testEnv";

const env = makeTestEnv();
const SERIAL_MESSAGE = "An asset with this serial number already exists.";
const CATEGORY_GONE_MESSAGE = "The category was deleted while the asset was being saved. Please choose a category again.";
const CHECKED_OUT_MESSAGE = "This asset is checked out, so it cannot be deleted.";
const CHANGED_MESSAGE = "The asset changed at the same time. Please try again.";

let app: ReturnType<typeof createApp>;
let adminToken: string;
let categoryId: number;
let counter = 0;
let tagCounter = 0;

async function makeUserToken(role: Role): Promise<string> {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: "Test User",
      email: `assetw${counter}@test.local`,
      passwordHash: "not-a-real-hash",
      passwordChangedAt: new Date(Date.now() - 60_000),
      role,
    },
  });
  return signToken({ userId: user.id, secret: env.JWT_SECRET, expiresIn: "8h", now: new Date() });
}

function put(id: number | string, body?: unknown) {
  const req = request(app).put(`/api/assets/${id}`).set("Authorization", `Bearer ${adminToken}`);
  return body === undefined ? req : req.send(body as object);
}

function del(id: number | string) {
  return request(app).delete(`/api/assets/${id}`).set("Authorization", `Bearer ${adminToken}`);
}

async function makeAsset(data: Partial<Prisma.AssetUncheckedCreateInput> = {}) {
  tagCounter += 1;
  return prisma.asset.create({ data: { assetTag: `T-${tagCounter}`, name: "Thing", categoryId, ...data } });
}

const paths = (res: { body: { error: { details: { path: string }[] } } }) => res.body.error.details.map((d) => d.path);

beforeEach(async () => {
  await resetDb();
  app = createApp(env, testAppOptions());
  adminToken = await makeUserToken("ADMIN");
  categoryId = (await prisma.category.create({ data: { name: "Laptops" } })).id;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("PUT /api/assets/:id: what is written", () => {
  it("returns the admin field set with exact keys", async () => {
    const asset = await makeAsset();
    const res = await put(asset.id, { name: "Renamed" });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(
      ["assetTag", "category", "condition", "id", "name", "purchaseDate", "purchasePrice", "serialNumber", "status"].sort(),
    );
    expect(res.body.data).toMatchObject({ id: asset.id, name: "Renamed", category: { id: categoryId, name: "Laptops" } });
  });

  it("leaves every omitted field unchanged", async () => {
    const asset = await makeAsset({
      serialNumber: "SN-KEEP",
      purchaseDate: new Date("2020-01-15T00:00:00Z"),
      purchasePrice: "10.50",
      status: "UNDER_REPAIR",
      condition: "FAIR",
    });
    const res = await put(asset.id, { name: "Renamed" });
    expect(res.status).toBe(200);
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row).toMatchObject({
      name: "Renamed",
      assetTag: asset.assetTag,
      serialNumber: "SN-KEEP",
      categoryId,
      status: "UNDER_REPAIR",
      condition: "FAIR",
    });
    expect(row.purchaseDate?.toISOString()).toBe("2020-01-15T00:00:00.000Z");
    expect(row.purchasePrice?.toFixed(2)).toBe("10.50");
  });

  it("updates name, serial, date and price together and returns the price with two decimals", async () => {
    const asset = await makeAsset();
    const res = await put(asset.id, {
      name: "  New name  ",
      serialNumber: "SN-NEW",
      purchaseDate: "2019-12-31",
      purchasePrice: "5.5",
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: "New name",
      serialNumber: "SN-NEW",
      purchaseDate: "2019-12-31",
      purchasePrice: "5.50",
    });
  });

  const fields = ["serialNumber", "purchaseDate", "purchasePrice"];
  const clearCases: [string, string | null][] = fields.flatMap((field) =>
    [null, "", "   "].map((value): [string, string | null] => [field, value]),
  );

  it.each(clearCases)("clears %s when it is sent as %j, and keeps the other optional fields", async (field, value) => {
    const asset = await makeAsset({
      serialNumber: "SN-CLEAR",
      purchaseDate: new Date("2020-01-15T00:00:00Z"),
      purchasePrice: "5.00",
    });
    const res = await put(asset.id, { [field]: value });
    expect(res.status).toBe(200);
    expect(res.body.data[field]).toBeNull();
    for (const other of fields.filter((f) => f !== field)) expect(res.body.data[other]).not.toBeNull();
  });

  it("does not write a ConditionLog and does not change status or condition", async () => {
    const asset = await makeAsset({ status: "RETIRED", condition: "NEEDS_REPAIR" });
    await put(asset.id, { name: "Renamed" });
    expect(await prisma.conditionLog.count()).toBe(0);
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row).toMatchObject({ status: "RETIRED", condition: "NEEDS_REPAIR" });
  });

  it("is allowed on a CHECKED_OUT asset, and the status stays", async () => {
    const asset = await makeAsset({ status: "CHECKED_OUT" });
    const res = await put(asset.id, { name: "Renamed while out" });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CHECKED_OUT");
  });

  it("refreshes updatedAt (measured by this test, not assumed)", async () => {
    const asset = await makeAsset();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await put(asset.id, { name: "After" });
    const after = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(after.updatedAt.getTime()).toBeGreaterThan(asset.updatedAt.getTime());
  });
});

describe("PUT /api/assets/:id: rejected input", () => {
  it.each([
    ["status", { status: "RETIRED" }],
    ["condition", { condition: "DAMAGED" }],
    ["assetTag", { assetTag: "AB-9999" }],
    ["isDeleted", { isDeleted: true }],
    ["an unknown field", { color: "red" }],
  ])("rejects %s and changes nothing", async (_label, extra) => {
    const asset = await makeAsset();
    const res = await put(asset.id, { name: "Should not be saved", ...extra });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row.name).toBe("Thing");
  });

  it("is 400 for an empty object and for no body", async () => {
    const asset = await makeAsset();
    expect((await put(asset.id, {})).status).toBe(400);
    expect((await put(asset.id)).status).toBe(400);
  });

  it.each([
    ["name null", { name: null }],
    ["name blank", { name: "   " }],
    ["name 201 characters", { name: "a".repeat(201) }],
    ["categoryId null", { categoryId: null }],
    ["categoryId zero", { categoryId: 0 }],
    ["categoryId a string", { categoryId: "1" }],
    ["serial 101 characters", { serialNumber: "s".repeat(101) }],
    ["serial a number", { serialNumber: 5 }],
    ["price negative", { purchasePrice: "-1" }],
    ["price three decimals", { purchasePrice: "1.234" }],
    ["price nine digits", { purchasePrice: "100000000" }],
    ["price a number", { purchasePrice: 5 }],
    ["date in the future", { purchaseDate: "2999-12-31" }],
    ["date impossible", { purchaseDate: "2026-02-31" }],
    ["date a number", { purchaseDate: 20200115 }],
  ])("rejects %s", async (_label, body) => {
    const asset = await makeAsset();
    const res = await put(asset.id, body);
    expect(res.status).toBe(400);
  });

  it("accepts the price limits 0 and 99999999.99", async () => {
    const asset = await makeAsset();
    const low = await put(asset.id, { purchasePrice: "0" });
    const high = await put(asset.id, { purchasePrice: "99999999.99" });
    expect(low.body.data.purchasePrice).toBe("0.00");
    expect(high.body.data.purchasePrice).toBe("99999999.99");
  });

  it.each(["abc", "0", "1e3", "-1"])("is 400 for the id %s", async (id) => {
    const res = await put(id, { name: "X" });
    expect(res.status).toBe(400);
  });
});

describe("PUT /api/assets/:id: not found", () => {
  it("is 404 for an unknown id", async () => {
    const res = await put(999999, { name: "X" });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: "NOT_FOUND", message: "Asset not found." });
  });

  it("is 404 for a soft-deleted asset, and nothing is written", async () => {
    const asset = await makeAsset({ isDeleted: true });
    const res = await put(asset.id, { name: "Should not be saved" });
    expect(res.status).toBe(404);
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row.name).toBe("Thing");
  });
});

describe("PUT /api/assets/:id: serial number", () => {
  it("is 409 for a duplicate that differs only by case, and the asset is unchanged", async () => {
    await makeAsset({ serialNumber: "SN-A" });
    const other = await makeAsset();
    const res = await put(other.id, { name: "Changed", serialNumber: "sn-a" });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "CONFLICT", message: SERIAL_MESSAGE });
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: other.id } });
    expect(row).toMatchObject({ name: "Thing", serialNumber: null });
  });

  it("allows an asset to keep its own serial number, even with a different case", async () => {
    const asset = await makeAsset({ serialNumber: "SN-OWN" });
    const same = await put(asset.id, { serialNumber: "SN-OWN" });
    const cased = await put(asset.id, { serialNumber: "sn-own" });
    expect([same.status, cased.status]).toEqual([200, 200]);
  });

  it("allows a serial number that only a soft-deleted asset has", async () => {
    await makeAsset({ serialNumber: "SN-GONE", isDeleted: true });
    const asset = await makeAsset();
    const res = await put(asset.id, { serialNumber: "sn-gone" });
    expect(res.status).toBe(200);
  });
});

describe("PUT /api/assets/:id: category", () => {
  it("moves the asset to another category", async () => {
    const other = await prisma.category.create({ data: { name: "Monitors" } });
    const asset = await makeAsset();
    const res = await put(asset.id, { categoryId: other.id });
    expect(res.status).toBe(200);
    expect(res.body.data.category).toEqual({ id: other.id, name: "Monitors" });
  });

  it("is 400 with a field error for a category that does not exist", async () => {
    const asset = await makeAsset();
    const res = await put(asset.id, { categoryId: 999999 });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: "categoryId", message: "This category does not exist." }]);
    expect(paths(res)).toEqual(["categoryId"]);
  });

  it("is 409 when the category disappears after the check, and the asset is unchanged", async () => {
    const asset = await makeAsset();
    vi.spyOn(prisma.category, "findUnique").mockResolvedValueOnce({ id: 999999 } as never);
    const res = await put(asset.id, { name: "Should not be saved", categoryId: 999999 });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "CONFLICT", message: CATEGORY_GONE_MESSAGE });
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row).toMatchObject({ name: "Thing", categoryId });
  });
});

describe("DELETE /api/assets/:id", () => {
  it("soft-deletes: the row stays, isDeleted is true, and the answer is the id", async () => {
    const asset = await makeAsset();
    const res = await del(asset.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { id: asset.id } });
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row.isDeleted).toBe(true);
  });

  it.each(["AVAILABLE", "UNDER_REPAIR", "RETIRED"] as const)("allows deleting a %s asset", async (status) => {
    const asset = await makeAsset({ status });
    const res = await del(asset.id);
    expect(res.status).toBe(200);
  });

  it("is 409 for a CHECKED_OUT asset and changes nothing", async () => {
    const asset = await makeAsset({ status: "CHECKED_OUT" });
    const res = await del(asset.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "CONFLICT", message: CHECKED_OUT_MESSAGE });
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row.isDeleted).toBe(false);
  });

  it("is 404 for an unknown id and for an asset that is already deleted", async () => {
    const unknown = await del(999999);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toMatchObject({ code: "NOT_FOUND", message: "Asset not found." });
    const asset = await makeAsset({ isDeleted: true });
    expect((await del(asset.id)).status).toBe(404);
  });

  it("is 404 the second time", async () => {
    const asset = await makeAsset();
    expect((await del(asset.id)).status).toBe(200);
    expect((await del(asset.id)).status).toBe(404);
  });

  it("gives one 200 and one 404 for two concurrent deletes", async () => {
    const asset = await makeAsset();
    const results = await Promise.all([del(asset.id), del(asset.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
  });

  it("is 409 (not 404, not 500) when the write finds nothing but the asset is still there", async () => {
    const asset = await makeAsset();
    vi.spyOn(prisma.asset, "updateMany").mockResolvedValueOnce({ count: 0 } as never);
    const res = await del(asset.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "CONFLICT", message: CHANGED_MESSAGE });
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(row.isDeleted).toBe(false);
  });

  it("keeps the ConditionLog rows of a deleted asset", async () => {
    const asset = await makeAsset();
    const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
    await prisma.conditionLog.create({
      data: { assetId: asset.id, condition: "GOOD", recordedById: admin.id },
    });
    await del(asset.id);
    expect(await prisma.conditionLog.count({ where: { assetId: asset.id } })).toBe(1);
  });

  it("is 404 on the detail route after a delete", async () => {
    const asset = await makeAsset();
    await del(asset.id);
    const res = await request(app).get(`/api/assets/${asset.id}`).set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });

  it.each(["abc", "0", "1e3", "-1"])("is 400 for the id %s", async (id) => {
    const res = await del(id);
    expect(res.status).toBe(400);
  });
});
