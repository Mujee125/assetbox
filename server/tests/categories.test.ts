import type { Role } from "@prisma/client";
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
let admin: string;
let employee: string;
let counter = 0;

async function tokenFor(role: Role): Promise<string> {
  counter += 1;
  const user = await prisma.user.create({
    data: {
      name: "Test User",
      email: `cat${counter}@test.local`,
      passwordHash: "not-a-real-hash",
      passwordChangedAt: new Date(Date.now() - 60_000),
      role,
    },
  });
  return signToken({ userId: user.id, secret: env.JWT_SECRET, expiresIn: "8h", now: new Date() });
}

type Method = "get" | "post" | "put" | "delete";
function send(method: Method, path: string, token?: string, body?: unknown) {
  const req = request(app)[method](path);
  if (token) req.set("Authorization", `Bearer ${token}`);
  return body === undefined ? req : req.send(body as object);
}

const make = (name: string) => prisma.category.create({ data: { name } });
const makeAsset = (categoryId: number, assetTag: string, isDeleted = false) =>
  prisma.asset.create({ data: { assetTag, name: "Thing", categoryId, isDeleted } });

beforeEach(async () => {
  await resetDb();
  app = createApp(env, testAppOptions());
  admin = await tokenFor("ADMIN");
  employee = await tokenFor("EMPLOYEE");
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/categories", () => {
  it("gives an empty list when there are no categories", async () => {
    const res = await send("get", "/api/categories", employee);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: [] });
  });

  it("shows an employee only id and name", async () => {
    const a = await make("Laptops");
    const res = await send("get", "/api/categories", employee);
    expect(res.body.data).toEqual([{ id: a.id, name: "Laptops" }]);
  });

  it("shows an admin assetCount, which includes soft-deleted assets", async () => {
    const c = await make("Laptops");
    await makeAsset(c.id, "T-1");
    await makeAsset(c.id, "T-2", true);
    await make("Empty");
    const res = await send("get", "/api/categories", admin);
    expect(res.body.data).toEqual([
      { id: expect.any(Number), name: "Empty", assetCount: 0 },
      { id: c.id, name: "Laptops", assetCount: 2 },
    ]);
  });

  it("sorts by name ignoring case and accents", async () => {
    for (const name of ["zebra", "Apple", "banana", "Éclair"]) await make(name);
    const res = await send("get", "/api/categories", employee);
    expect(res.body.data.map((c: { name: string }) => c.name)).toEqual(["Apple", "banana", "Éclair", "zebra"]);
  });

  it("returns at most 200 categories (the first 200 created)", async () => {
    await prisma.category.createMany({
      data: Array.from({ length: 201 }, (_v, i) => ({ name: `Cat ${String(i).padStart(3, "0")}` })),
    });
    const res = await send("get", "/api/categories", admin);
    expect(res.body.data).toHaveLength(200);
    const names = res.body.data.map((c: { name: string }) => c.name);
    expect(names).toContain("Cat 199");
    expect(names).not.toContain("Cat 200");
  });

  it("refuses an unknown query key with 400", async () => {
    const res = await send("get", "/api/categories?page=2", admin);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("gives 401 without a token", async () => {
    expect((await send("get", "/api/categories")).status).toBe(401);
  });
});

describe("POST /api/categories", () => {
  it("creates a category, trimmed, with 201", async () => {
    const res = await send("post", "/api/categories", admin, { name: "  Laptops  " });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ id: expect.any(Number), name: "Laptops", assetCount: 0 });
    expect(await prisma.category.count({ where: { name: "Laptops" } })).toBe(1);
  });

  it("accepts 100 characters and refuses 101", async () => {
    expect((await send("post", "/api/categories", admin, { name: "a".repeat(100) })).status).toBe(201);
    expect((await send("post", "/api/categories", admin, { name: "b".repeat(101) })).status).toBe(400);
  });

  it.each([
    ["empty body object", {}],
    ["blank name", { name: "   " }],
    ["empty name", { name: "" }],
    ["number as name", { name: 123 }],
    ["null name", { name: null }],
    ["extra key", { name: "Ok", extra: 1 }],
    ["NUL character", { name: "a\u0000b" }],
    ["new line", { name: "a\nb" }],
  ])("refuses %s with 400 and creates nothing", async (_label, body) => {
    const res = await send("post", "/api/categories", admin, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(await prisma.category.count()).toBe(0);
  });

  it("refuses a request with no body with 400", async () => {
    expect((await send("post", "/api/categories", admin)).status).toBe(400);
  });

  it("refuses a duplicate that differs only by case, with a clear 409", async () => {
    await make("Laptops");
    const res = await send("post", "/api/categories", admin, { name: "LAPTOPS" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
    expect(res.body.error.message).toBe("A category with this name already exists.");
    expect(await prisma.category.count()).toBe(1);
  });

  it("refuses a duplicate that differs by spaces around the name", async () => {
    await make("Laptops");
    expect((await send("post", "/api/categories", admin, { name: "  laptops " })).status).toBe(409);
  });

  it("lets only one of two simultaneous equal requests win", async () => {
    const [a, b] = await Promise.all([
      send("post", "/api/categories", admin, { name: "Dup" }),
      send("post", "/api/categories", admin, { name: "dup" }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await prisma.category.count()).toBe(1);
  });

  it("gives 403 for an employee and creates nothing", async () => {
    const res = await send("post", "/api/categories", employee, { name: "Nope" });
    expect(res.status).toBe(403);
    expect(await prisma.category.count()).toBe(0);
  });

  it("gives 401 without a token", async () => {
    expect((await send("post", "/api/categories", undefined, { name: "Nope" })).status).toBe(401);
  });
});

describe("PUT /api/categories/:id", () => {
  it("renames, trimmed, and returns the admin shape", async () => {
    const c = await make("Laptops");
    await makeAsset(c.id, "T-1");
    const res = await send("put", `/api/categories/${c.id}`, admin, { name: "  Notebooks " });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: c.id, name: "Notebooks", assetCount: 1 });
  });

  it("allows renaming to its own name and to a case-only change", async () => {
    const c = await make("Laptops");
    expect((await send("put", `/api/categories/${c.id}`, admin, { name: "Laptops" })).status).toBe(200);
    const res = await send("put", `/api/categories/${c.id}`, admin, { name: "LAPTOPS" });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe("LAPTOPS");
  });

  it("refuses another category's name, also in a different case, and keeps the old name", async () => {
    await make("Monitors");
    const c = await make("Laptops");
    const res = await send("put", `/api/categories/${c.id}`, admin, { name: "monitors" });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("A category with this name already exists.");
    expect((await prisma.category.findUniqueOrThrow({ where: { id: c.id } })).name).toBe("Laptops");
  });

  it("gives 404 for an unknown id", async () => {
    const res = await send("put", "/api/categories/999999", admin, { name: "Ghost" });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it.each(["abc", "0", "-1", "1.5", "2147483648"])("gives 400 for the id %s", async (id) => {
    expect((await send("put", `/api/categories/${id}`, admin, { name: "X" })).status).toBe(400);
  });

  it("refuses a bad body with 400 and keeps the name", async () => {
    const c = await make("Laptops");
    expect((await send("put", `/api/categories/${c.id}`, admin, {})).status).toBe(400);
    expect((await send("put", `/api/categories/${c.id}`, admin, { name: "  " })).status).toBe(400);
    expect((await send("put", `/api/categories/${c.id}`, admin, { name: "x".repeat(101) })).status).toBe(400);
    expect((await prisma.category.findUniqueOrThrow({ where: { id: c.id } })).name).toBe("Laptops");
  });

  it("gives 403 for an employee and keeps the name", async () => {
    const c = await make("Laptops");
    expect((await send("put", `/api/categories/${c.id}`, employee, { name: "Hacked" })).status).toBe(403);
    expect((await prisma.category.findUniqueOrThrow({ where: { id: c.id } })).name).toBe("Laptops");
  });

  it("gives 401 without a token", async () => {
    const c = await make("Laptops");
    expect((await send("put", `/api/categories/${c.id}`, undefined, { name: "X" })).status).toBe(401);
  });
});

describe("DELETE /api/categories/:id", () => {
  it("deletes an unused category", async () => {
    const c = await make("Laptops");
    const res = await send("delete", `/api/categories/${c.id}`, admin);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { id: c.id } });
    expect(await prisma.category.count()).toBe(0);
  });

  it("refuses with 409 when an asset uses it", async () => {
    const c = await make("Laptops");
    await makeAsset(c.id, "T-1");
    const res = await send("delete", `/api/categories/${c.id}`, admin);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
    expect(res.body.error.message).toContain("used by assets (including deleted ones)");
    expect(await prisma.category.count()).toBe(1);
  });

  it("refuses with 409 when only a soft-deleted asset uses it", async () => {
    const c = await make("Laptops");
    await makeAsset(c.id, "T-1", true);
    const res = await send("delete", `/api/categories/${c.id}`, admin);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain("used by assets (including deleted ones)");
    expect(await prisma.category.count()).toBe(1);
  });

  it("works again once no asset uses it", async () => {
    const c = await make("Laptops");
    await makeAsset(c.id, "T-1");
    expect((await send("delete", `/api/categories/${c.id}`, admin)).status).toBe(409);
    await prisma.asset.deleteMany();
    expect((await send("delete", `/api/categories/${c.id}`, admin)).status).toBe(200);
  });

  it("gives 404 for an unknown id, also when deleted twice", async () => {
    const c = await make("Laptops");
    expect((await send("delete", `/api/categories/${c.id}`, admin)).status).toBe(200);
    const again = await send("delete", `/api/categories/${c.id}`, admin);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe("NOT_FOUND");
  });

  it.each(["abc", "0", "-1"])("gives 400 for the id %s", async (id) => {
    expect((await send("delete", `/api/categories/${id}`, admin)).status).toBe(400);
  });

  it("gives 403 for an employee and keeps the category", async () => {
    const c = await make("Laptops");
    expect((await send("delete", `/api/categories/${c.id}`, employee)).status).toBe(403);
    expect(await prisma.category.count()).toBe(1);
  });

  it("gives 401 without a token", async () => {
    const c = await make("Laptops");
    expect((await send("delete", `/api/categories/${c.id}`)).status).toBe(401);
  });
});
