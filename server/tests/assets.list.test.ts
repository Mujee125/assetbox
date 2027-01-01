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

type Item = { name: string; id: number };

async function makeUser(role: Role) {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: "Test User",
      email: `assetl${counter}@test.local`,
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
  return prisma.asset.create({ data: { assetTag: `L-${tagCounter}`, name: "Thing", categoryId, ...data } });
}

function list(query: string | Record<string, string>, token?: string) {
  const req = request(app).get("/api/assets").query(query);
  return token ? req.set("Authorization", `Bearer ${token}`) : req;
}

function names(body: { data: Item[] }) {
  return body.data.map((item) => item.name);
}

const ADMIN_KEYS = ["assetTag", "category", "condition", "id", "name", "serialNumber", "status"];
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

describe("GET /api/assets: access", () => {
  it("answers 401 without a token and with a bad token", async () => {
    expect((await list({})).status).toBe(401);
    expect((await list({}, "not-a-token")).status).toBe(401);
  });

  it("is never cached", async () => {
    const res = await list({}, admin.token);
    expect(res.headers["cache-control"]).toContain("no-store");
  });
});

describe("GET /api/assets: filters, scope and shape", () => {
  let monitorsId: number;

  beforeEach(async () => {
    monitorsId = (await prisma.category.create({ data: { name: "Monitors" } })).id;
    await makeAsset({
      name: "Alpha",
      status: "AVAILABLE",
      condition: "GOOD",
      serialNumber: "SN-A",
      purchaseDate: new Date("2020-01-15T00:00:00Z"),
      purchasePrice: "10.5",
    });
    await makeAsset({ name: "Bravo", status: "CHECKED_OUT", condition: "FAIR" });
    await makeAsset({ name: "Charlie", status: "UNDER_REPAIR", condition: "DAMAGED", categoryId: monitorsId });
    await makeAsset({ name: "Delta", status: "AVAILABLE", condition: "NEEDS_REPAIR", categoryId: monitorsId });
    await makeAsset({ name: "Echo", status: "RETIRED", condition: "GOOD", categoryId: monitorsId });
    await makeAsset({ name: "Ghost", status: "AVAILABLE", isDeleted: true });
  });

  it("admin sees every non-deleted asset of any status, in name order, with meta", async () => {
    const res = await list({}, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(names(res.body)).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, total: 5 });
  });

  it("admin items have the reduced list keys: a serial number but no purchase date or price", async () => {
    const res = await list({}, admin.token);
    for (const item of res.body.data) {
      expect(Object.keys(item).sort()).toEqual(ADMIN_KEYS);
    }
    expect(res.body.data[0].serialNumber).toBe("SN-A");
    expect(res.body.data[0].category).toMatchObject({ name: "Laptops" });
  });

  it("filters by status alone", async () => {
    const res = await list({ status: "AVAILABLE" }, admin.token);
    expect(names(res.body)).toEqual(["Alpha", "Delta"]);
    expect(res.body.meta.total).toBe(2);
  });

  it("filters by condition alone", async () => {
    const res = await list({ condition: "GOOD" }, admin.token);
    expect(names(res.body)).toEqual(["Alpha", "Echo"]);
  });

  it("filters by category alone", async () => {
    const res = await list({ categoryId: String(monitorsId) }, admin.token);
    expect(names(res.body)).toEqual(["Charlie", "Delta", "Echo"]);
  });

  it("combines status and category", async () => {
    const res = await list({ status: "AVAILABLE", categoryId: String(monitorsId) }, admin.token);
    expect(names(res.body)).toEqual(["Delta"]);
  });

  it("combines status, condition and category, and can end with an empty list", async () => {
    const hit = await list(
      { status: "AVAILABLE", condition: "NEEDS_REPAIR", categoryId: String(monitorsId) },
      admin.token,
    );
    expect(names(hit.body)).toEqual(["Delta"]);
    const none = await list({ status: "AVAILABLE", condition: "GOOD", categoryId: String(monitorsId) }, admin.token);
    expect(none.status).toBe(200);
    expect(none.body.data).toEqual([]);
    expect(none.body.meta.total).toBe(0);
  });

  it("combines a search with a filter", async () => {
    const res = await list({ q: "a", status: "AVAILABLE" }, admin.token);
    expect(names(res.body)).toEqual(["Alpha", "Delta"]);
  });

  it("a category id that does not exist gives an empty list, not an error", async () => {
    const res = await list({ categoryId: "999999" }, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it("a deleted asset is never found, not even by search or by admin", async () => {
    const res = await list({ q: "ghost" }, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it("employee sees no deleted and no RETIRED assets", async () => {
    const res = await list({}, employee.token);
    expect(res.status).toBe(200);
    expect(names(res.body)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(res.body.meta.total).toBe(4);
  });

  it("employee items have only the reduced keys", async () => {
    const res = await list({}, employee.token);
    for (const item of res.body.data) {
      expect(Object.keys(item).sort()).toEqual(EMPLOYEE_KEYS);
    }
  });

  it("employee filtering status=RETIRED gets an empty list, and cannot find it by search", async () => {
    const byStatus = await list({ status: "RETIRED" }, employee.token);
    expect(byStatus.status).toBe(200);
    expect(byStatus.body.data).toEqual([]);
    expect(byStatus.body.meta.total).toBe(0);
    const bySearch = await list({ q: "echo" }, employee.token);
    expect(bySearch.body.data).toEqual([]);
  });

  it("employee can use the other filters", async () => {
    const res = await list({ status: "AVAILABLE", categoryId: String(monitorsId) }, employee.token);
    expect(names(res.body)).toEqual(["Delta"]);
  });

  it("admin can find the RETIRED asset", async () => {
    const res = await list({ status: "RETIRED" }, admin.token);
    expect(names(res.body)).toEqual(["Echo"]);
  });
});

describe("GET /api/assets: bad query values are a 400", () => {
  it.each([
    ["an unknown key", "foo=bar"],
    ["a sort key that does not exist", "sort=name"],
    ["an unknown status", "status=BROKEN"],
    ["a lower-case status", "status=available"],
    ["an unknown condition", "condition=SHINY"],
    ["an empty status", "status="],
    ["an empty condition", "condition="],
    ["an empty categoryId", "categoryId="],
    ["a categoryId of 0", "categoryId=0"],
    ["a categoryId that is not a number", "categoryId=abc"],
    ["a categoryId above the maximum", "categoryId=2147483648"],
    ["page 0", "page=0"],
    ["page 10001", "page=10001"],
    ["a negative page", "page=-1"],
    ["a decimal page", "page=1.5"],
    ["a page with a leading zero", "page=01"],
    ["a page that is not a number", "page=abc"],
    ["pageSize 0", "pageSize=0"],
    ["pageSize 51", "pageSize=51"],
    ["a repeated status", "status=AVAILABLE&status=GOOD"],
    ["a repeated condition", "condition=GOOD&condition=FAIR"],
    ["a repeated q", "q=a&q=b"],
    ["a repeated page", "page=1&page=2"],
    ["a repeated pageSize", "pageSize=5&pageSize=6"],
    ["a repeated categoryId", "categoryId=1&categoryId=2"],
  ])("%s", async (_label, query) => {
    const res = await list(query, admin.token);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("the same bad values are also a 400 for an employee", async () => {
    expect((await list("foo=bar", employee.token)).status).toBe(400);
    expect((await list("page=0", employee.token)).status).toBe(400);
  });
});

describe("GET /api/assets: pagination and order", () => {
  it("uses page 1 and pageSize 10 by default and reports the total", async () => {
    for (let i = 1; i <= 12; i += 1) {
      await makeAsset({ name: `Item ${String(i).padStart(2, "0")}` });
    }
    const res = await list({}, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(10);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, total: 12 });
    expect(names(res.body)[0]).toBe("Item 01");
    expect(names(res.body)[9]).toBe("Item 10");
  });

  it("page 2 has the rest", async () => {
    for (let i = 1; i <= 12; i += 1) {
      await makeAsset({ name: `Item ${String(i).padStart(2, "0")}` });
    }
    const res = await list({ page: "2" }, admin.token);
    expect(names(res.body)).toEqual(["Item 11", "Item 12"]);
    expect(res.body.meta).toEqual({ page: 2, pageSize: 10, total: 12 });
  });

  it("a page past the end is an empty list with the real total", async () => {
    await makeAsset({ name: "One" });
    await makeAsset({ name: "Two" });
    const res = await list({ page: "5" }, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toEqual({ page: 5, pageSize: 10, total: 2 });
    const last = await list({ page: "10000" }, admin.token);
    expect(last.status).toBe(200);
    expect(last.body.data).toEqual([]);
  });

  it("accepts pageSize 1 and 50 and reports them in meta", async () => {
    await makeAsset({ name: "One" });
    await makeAsset({ name: "Two" });
    const one = await list({ pageSize: "1" }, admin.token);
    expect(names(one.body)).toEqual(["One"]);
    expect(one.body.meta).toEqual({ page: 1, pageSize: 1, total: 2 });
    const fifty = await list({ pageSize: "50" }, admin.token);
    expect(fifty.status).toBe(200);
    expect(fifty.body.meta.pageSize).toBe(50);
  });

  it("paging with the same name everywhere shows each asset once, in id order", async () => {
    const created: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      created.push((await makeAsset({ name: "Same" })).id);
    }
    const seen: number[] = [];
    for (const page of ["1", "2", "3"]) {
      const res = await list({ page, pageSize: "2" }, admin.token);
      expect(res.status).toBe(200);
      for (const item of res.body.data as Item[]) {
        seen.push(item.id);
      }
    }
    expect(seen).toEqual([...created].sort((a, b) => a - b));
    expect(new Set(seen).size).toBe(5);
  });

  it("orders by name, not by creation order", async () => {
    await makeAsset({ name: "Charlie" });
    await makeAsset({ name: "Alpha" });
    await makeAsset({ name: "Bravo" });
    const res = await list({}, admin.token);
    expect(names(res.body)).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("an empty database gives an empty list with total 0", async () => {
    const res = await list({}, admin.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, total: 0 });
  });
});
