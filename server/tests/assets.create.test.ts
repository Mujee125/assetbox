import type { Role } from "@prisma/client";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { createAssetService } from "../src/services/assetService";
import { todayPKT } from "../src/utils/dates";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";
import { testAppOptions } from "./helpers/testApp";
import { makeTestEnv } from "./helpers/testEnv";

const env = makeTestEnv();
const SERIAL_MESSAGE = "An asset with this serial number already exists.";
const CATEGORY_GONE_MESSAGE = "The category was deleted while the asset was being saved. Please choose a category again.";

let app: ReturnType<typeof createApp>;
let admin: { id: number; token: string };
let categoryId: number;
let counter = 0;

async function makeUser(role: Role) {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: "Test User",
      email: `asset${counter}@test.local`,
      passwordHash: "not-a-real-hash",
      passwordChangedAt: new Date(Date.now() - 60_000),
      role,
    },
  });
  const token = signToken({ userId: user.id, secret: env.JWT_SECRET, expiresIn: "8h", now: new Date() });
  return { id: user.id, token };
}

function post(body?: unknown) {
  const req = request(app).post("/api/assets").set("Authorization", `Bearer ${admin.token}`);
  return body === undefined ? req : req.send(body as object);
}

const valid = (extra: Record<string, unknown> = {}) => ({ name: "Dell XPS", categoryId, ...extra });
const tagFor = (id: number) => `AB-${String(id).padStart(4, "0")}`;
const paths = (res: { body: { error: { details: { path: string }[] } } }) => res.body.error.details.map((d) => d.path);

beforeEach(async () => {
  await resetDb();
  app = createApp(env, testAppOptions());
  admin = await makeUser("ADMIN");
  categoryId = (await prisma.category.create({ data: { name: "Laptops" } })).id;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /api/assets: tag, shape and first condition log", () => {
  it("creates an asset and returns the admin field set with exact keys", async () => {
    const res = await post(valid({ serialNumber: "SN-1", purchaseDate: "2020-01-15", purchasePrice: "120.5" }));
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data).sort()).toEqual(
      ["assetTag", "category", "condition", "id", "name", "purchaseDate", "purchasePrice", "serialNumber", "status"].sort(),
    );
    expect(res.body.data).toMatchObject({
      name: "Dell XPS",
      serialNumber: "SN-1",
      category: { id: categoryId, name: "Laptops" },
      purchaseDate: "2020-01-15",
      purchasePrice: "120.50",
      status: "AVAILABLE",
      condition: "GOOD",
    });
  });

  it("gives the tag AB- plus the padded id, and the next asset gets the next id", async () => {
    const first = await post(valid());
    const second = await post(valid({ name: "Second" }));
    expect(first.body.data.assetTag).toBe(tagFor(first.body.data.id));
    expect(second.body.data.id).toBe(first.body.data.id + 1);
    expect(second.body.data.assetTag).toBe(tagFor(second.body.data.id));
    expect(await prisma.asset.count({ where: { assetTag: { startsWith: "TMP-" } } })).toBe(0);
  });

  it("gives every asset from five concurrent creates its own tag", async () => {
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => post(valid({ name: `Concurrent ${n}` }))));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    const tags = results.map((r) => r.body.data.assetTag as string);
    expect(new Set(tags).size).toBe(5);
    for (const r of results) expect(r.body.data.assetTag).toBe(tagFor(r.body.data.id));
  });

  it("writes the first ConditionLog with no checkout, the admin as recorder and the notes", async () => {
    const res = await post(valid({ condition: "FAIR", notes: "Small scratch on the lid" }));
    const logs = await prisma.conditionLog.findMany({ where: { assetId: res.body.data.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      checkoutId: null,
      recordedById: admin.id,
      condition: "FAIR",
      notes: "Small scratch on the lid",
    });
  });

  it("does not store the price or the date as anything but the requested values", async () => {
    const res = await post(valid({ purchaseDate: "2020-01-15", purchasePrice: "120.5" }));
    const row = await prisma.asset.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.purchaseDate?.toISOString()).toBe("2020-01-15T00:00:00.000Z");
    expect(row.purchasePrice?.toFixed(2)).toBe("120.50");
  });
});

describe("POST /api/assets: initial condition rules", () => {
  it("defaults the condition to GOOD and the status to AVAILABLE", async () => {
    const res = await post(valid());
    expect(res.body.data).toMatchObject({ condition: "GOOD", status: "AVAILABLE" });
  });

  it.each(["GOOD", "FAIR"])("%s without notes gives an AVAILABLE asset", async (condition) => {
    const res = await post(valid({ condition }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ condition, status: "AVAILABLE" });
  });

  it.each(["DAMAGED", "NEEDS_REPAIR"])("%s with notes gives an UNDER_REPAIR asset", async (condition) => {
    const res = await post(valid({ condition, notes: "Screen cracked\nNeeds a new panel" }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ condition, status: "UNDER_REPAIR" });
    const log = await prisma.conditionLog.findFirstOrThrow({ where: { assetId: res.body.data.id } });
    expect(log.notes).toBe("Screen cracked\nNeeds a new panel");
  });

  it.each([
    ["missing", {}],
    ["null", { notes: null }],
    ["blank", { notes: "   " }],
  ])("DAMAGED with %s notes is 400 and nothing is saved", async (_label, extra) => {
    const res = await post(valid({ condition: "DAMAGED", ...extra }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(paths(res)).toContain("notes");
    expect(await prisma.asset.count()).toBe(0);
  });

  it("NEEDS_REPAIR without notes is 400", async () => {
    const res = await post(valid({ condition: "NEEDS_REPAIR" }));
    expect(res.status).toBe(400);
  });

  it.each(["BROKEN", "good", "", null, 1])("rejects the condition %j", async (condition) => {
    const res = await post(valid({ condition }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/assets: category", () => {
  it("is 400 with a field error when the category does not exist", async () => {
    const res = await post(valid({ categoryId: 999999 }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual([{ path: "categoryId", message: "This category does not exist." }]);
  });

  it("is 400 when categoryId is missing", async () => {
    const res = await post({ name: "No category" });
    expect(res.status).toBe(400);
    expect(paths(res)).toContain("categoryId");
  });

  it.each([
    ["zero", 0],
    ["negative", -1],
    ["a decimal", 1.5],
    ["a string", "1"],
    ["null", null],
    ["too large", 2147483648],
  ])("rejects categoryId that is %s", async (_label, value) => {
    const res = await post(valid({ categoryId: value }));
    expect(res.status).toBe(400);
  });

  it("is 409 (not 400 and not 500) when the category disappears after the check", async () => {
    // The check passes for a category that does not exist, so the database foreign key decides.
    vi.spyOn(prisma.category, "findUnique").mockResolvedValueOnce({ id: 999999 } as never);
    const res = await post(valid({ categoryId: 999999 }));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "CONFLICT", message: CATEGORY_GONE_MESSAGE });
    expect(await prisma.asset.count()).toBe(0);
    expect(await prisma.conditionLog.count()).toBe(0);
  });

  it("does not turn another foreign key error into the category message, and rolls back", async () => {
    // A recorder id that does not exist breaks a different foreign key (ConditionLog to User).
    await expect(createAssetService().create({ name: "X", categoryId }, 999999)).rejects.toMatchObject({
      code: "P2003",
    });
    expect(await prisma.asset.count()).toBe(0);
  });
});

describe("POST /api/assets: text fields", () => {
  it("trims the name", async () => {
    const res = await post(valid({ name: "  Padded  " }));
    expect(res.body.data.name).toBe("Padded");
  });

  it.each([
    ["blank", "   "],
    ["empty", ""],
    ["201 characters", "a".repeat(201)],
    ["a control character", "Bad\u0000name"],
    ["a number", 5],
    ["null", null],
  ])("rejects a name that is %s", async (_label, name) => {
    const res = await post(valid({ name }));
    expect(res.status).toBe(400);
  });

  it("accepts a 200 character name", async () => {
    const res = await post(valid({ name: "a".repeat(200) }));
    expect(res.status).toBe(201);
  });

  it.each([
    ["101 characters", "s".repeat(101)],
    ["a control character", "SN\u0007-1"],
    ["a number", 123],
  ])("rejects a serial number that is %s", async (_label, serialNumber) => {
    const res = await post(valid({ serialNumber }));
    expect(res.status).toBe(400);
  });

  it("rejects notes longer than 500 characters", async () => {
    const res = await post(valid({ notes: "n".repeat(501) }));
    expect(res.status).toBe(400);
  });

  it("saves blank and null optional fields as null, and so does leaving them out", async () => {
    const bodies = [
      valid({ serialNumber: "   ", purchaseDate: "", purchasePrice: "", notes: "" }),
      valid({ serialNumber: null, purchaseDate: null, purchasePrice: null, notes: null }),
      valid(),
    ];
    for (const body of bodies) {
      const res = await post(body);
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ serialNumber: null, purchaseDate: null, purchasePrice: null });
      const log = await prisma.conditionLog.findFirstOrThrow({ where: { assetId: res.body.data.id } });
      expect(log.notes).toBeNull();
    }
  });

  it.each([
    ["status", { status: "RETIRED" }],
    ["assetTag", { assetTag: "AB-9999" }],
    ["isDeleted", { isDeleted: true }],
    ["an unknown field", { color: "red" }],
  ])("rejects the extra field %s", async (_label, extra) => {
    const res = await post(valid(extra));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(await prisma.asset.count()).toBe(0);
  });

  it("is 400 when there is no body at all", async () => {
    const res = await post();
    expect(res.status).toBe(400);
  });
});

describe("POST /api/assets: price", () => {
  it.each([
    ["0", "0.00"],
    ["0.00", "0.00"],
    ["120", "120.00"],
    ["120.5", "120.50"],
    ["99999999.99", "99999999.99"],
  ])("accepts %s and returns %s", async (sent, returned) => {
    const res = await post(valid({ purchasePrice: sent }));
    expect(res.status).toBe(201);
    expect(res.body.data.purchasePrice).toBe(returned);
  });

  it.each([
    ["negative", "-1"],
    ["exponent", "1e3"],
    ["three decimals", "1.234"],
    ["nine digits", "100000000"],
    ["letters", "abc"],
    ["a trailing point", "1."],
    ["a leading point", ".5"],
    ["a comma", "1,5"],
    ["a number instead of text", 5],
    ["a boolean", true],
    ["an object", {}],
  ])("rejects a price that is %s", async (_label, purchasePrice) => {
    const res = await post(valid({ purchasePrice }));
    expect(res.status).toBe(400);
    expect(paths(res)).toContain("purchasePrice");
    expect(await prisma.asset.count()).toBe(0);
  });
});

describe("POST /api/assets: purchase date", () => {
  it("accepts today in PKT and returns it unchanged", async () => {
    const today = todayPKT(new Date());
    const res = await post(valid({ purchaseDate: today }));
    expect(res.status).toBe(201);
    expect(res.body.data.purchaseDate).toBe(today);
  });

  it.each([
    ["in the future", "2999-12-31"],
    ["an impossible day", "2026-02-31"],
    ["not zero padded", "2026-1-5"],
    ["text", "abc"],
    ["with a time", "2020-01-15T00:00:00Z"],
    ["a number", 20200115],
    ["a boolean", false],
  ])("rejects a date that is %s", async (_label, purchaseDate) => {
    const res = await post(valid({ purchaseDate }));
    expect(res.status).toBe(400);
    expect(paths(res)).toContain("purchaseDate");
    expect(await prisma.asset.count()).toBe(0);
  });
});

describe("POST /api/assets: serial number", () => {
  it("is 409 with a clear message for a duplicate that differs only by case, and rolls back", async () => {
    const first = await post(valid({ serialNumber: "ABC-100" }));
    expect(first.status).toBe(201);
    const second = await post(valid({ name: "Other", serialNumber: "abc-100" }));
    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({ code: "CONFLICT", message: SERIAL_MESSAGE });
    expect(await prisma.asset.count()).toBe(1);
    expect(await prisma.conditionLog.count()).toBe(1);
  });

  it("compares the trimmed serial number", async () => {
    await post(valid({ serialNumber: "SN-TRIM" }));
    const res = await post(valid({ serialNumber: "  SN-TRIM  " }));
    expect(res.status).toBe(409);
  });

  it("allows the same serial number after the first asset is soft-deleted", async () => {
    const first = await post(valid({ serialNumber: "SN-REUSE" }));
    await prisma.asset.update({ where: { id: first.body.data.id }, data: { isDeleted: true } });
    const second = await post(valid({ serialNumber: "sn-reuse" }));
    expect(second.status).toBe(201);
  });

  it("allows many assets without a serial number", async () => {
    const a = await post(valid());
    const b = await post(valid({ name: "Second" }));
    expect([a.status, b.status]).toEqual([201, 201]);
  });

  it("gives one 201 and one 409 for two concurrent creates with the same serial number", async () => {
    const results = await Promise.all([
      post(valid({ name: "Race A", serialNumber: "SN-RACE" })),
      post(valid({ name: "Race B", serialNumber: "sn-race" })),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.asset.count()).toBe(1);
    expect(await prisma.conditionLog.count()).toBe(1);
  });
});
