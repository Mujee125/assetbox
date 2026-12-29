import { Prisma, type Role } from "@prisma/client";
import express, { type RequestHandler } from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db/prisma";
import { createAuthenticate, getAuthUser, type LoadUser } from "../src/middleware/authenticate";
import { errorHandler } from "../src/middleware/errorHandler";
import { requestId } from "../src/middleware/requestId";
import { requirePasswordChanged } from "../src/middleware/requirePasswordChanged";
import { requireRole } from "../src/middleware/requireRole";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";

const SECRET = "test-secret-test-secret-test-secret-123";
const NOW = new Date("2026-12-30T10:00:00.456Z");
const NOW_S = Math.floor(NOW.getTime() / 1000);

// A tiny app that uses the real middleware in the real order. Real routers will be mounted the same way.
function buildApp(extra: { loadUser?: LoadUser } = {}) {
  const app = express();
  app.use(requestId);
  const authenticate = createAuthenticate({ secret: SECRET, now: () => NOW, ...extra });
  const show: RequestHandler = (_req, res) => {
    const user = getAuthUser(res);
    res.json({ id: user.id, role: user.role });
  };
  app.get("/any-user", authenticate, show);
  app.get("/password-changed", authenticate, requirePasswordChanged, show);
  app.get("/admin-only", authenticate, requirePasswordChanged, requireRole("ADMIN"), show);
  app.use(errorHandler);
  return app;
}

let counter = 0;
async function createUser(
  data: Partial<{ role: Role; isActive: boolean; mustChangePassword: boolean; passwordChangedAt: Date }> = {},
) {
  counter += 1;
  return prisma.user.create({
    data: {
      name: "Test User",
      email: `user${counter}@test.local`,
      passwordHash: "not-a-real-hash",
      passwordChangedAt: NOW,
      ...data,
    },
  });
}

function tokenFor(userId: number, signedAt: Date = NOW) {
  return signToken({ userId, secret: SECRET, expiresIn: "8h", now: signedAt });
}

function get(app: express.Express, path: string, header?: string) {
  const req = request(app).get(path);
  return header === undefined ? req : req.set("Authorization", header);
}

function base64url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

beforeEach(async () => {
  await resetDb();
});

describe("authenticate: the header", () => {
  it.each([
    ["no header", undefined],
    ["Bearer alone", "Bearer"],
    ["a double space", "Bearer  TOKEN"],
    ["a wrong scheme", "Basic TOKEN"],
    ["a lowercase scheme", "bearer TOKEN"],
    ["no scheme", "TOKEN"],
    ["an extra part", "Bearer TOKEN extra"],
  ])("refuses %s", async (_name, template) => {
    const user = await createUser();
    const header = template?.replace("TOKEN", tokenFor(user.id));
    const res = await get(buildApp(), "/any-user", header);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("accepts a valid token and returns the user from the database", async () => {
    const user = await createUser({ role: "ADMIN" });
    const res = await get(buildApp(), "/any-user", `Bearer ${tokenFor(user.id)}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: user.id, role: "ADMIN" });
  });
});

describe("authenticate: the token", () => {
  it("refuses a malformed token", async () => {
    const res = await get(buildApp(), "/any-user", "Bearer not.a.token");
    expect(res.status).toBe(401);
  });

  it("refuses an expired token", async () => {
    const user = await createUser();
    const nineHoursAgo = new Date(NOW.getTime() - 9 * 3600 * 1000);
    const res = await get(buildApp(), "/any-user", `Bearer ${tokenFor(user.id, nineHoursAgo)}`);
    expect(res.status).toBe(401);
  });

  it("refuses a token signed with another secret", async () => {
    const user = await createUser();
    const token = jwt.sign({ sub: String(user.id), iat: NOW_S, exp: NOW_S + 3600 }, "another-secret-another-secret-123456");
    const res = await get(buildApp(), "/any-user", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("refuses alg none and HS512", async () => {
    const user = await createUser();
    const claims = { sub: String(user.id), iat: NOW_S, exp: NOW_S + 3600 };
    const none = `${base64url({ alg: "none", typ: "JWT" })}.${base64url(claims)}.`;
    const hs512 = jwt.sign(claims, SECRET, { algorithm: "HS512" });
    expect((await get(buildApp(), "/any-user", `Bearer ${none}`)).status).toBe(401);
    expect((await get(buildApp(), "/any-user", `Bearer ${hs512}`)).status).toBe(401);
  });

  it.each(["abc", "0", "-1", "1e3", "99999999999"])("refuses sub %j with 401, never 500", async (sub) => {
    const token = jwt.sign({ sub, iat: NOW_S, exp: NOW_S + 3600 }, SECRET);
    const res = await get(buildApp(), "/any-user", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("refuses a missing sub", async () => {
    const token = jwt.sign({ iat: NOW_S, exp: NOW_S + 3600 }, SECRET);
    expect((await get(buildApp(), "/any-user", `Bearer ${token}`)).status).toBe(401);
  });

  it("refuses a token for a user that does not exist", async () => {
    const res = await get(buildApp(), "/any-user", `Bearer ${tokenFor(999999)}`);
    expect(res.status).toBe(401);
  });
});

describe("authenticate: the user row", () => {
  it("refuses an inactive user", async () => {
    const user = await createUser({ isActive: false });
    const res = await get(buildApp(), "/any-user", `Bearer ${tokenFor(user.id)}`);
    expect(res.status).toBe(401);
  });

  it("refuses a token issued before the password change, accepts one from the same second", async () => {
    const user = await createUser({ passwordChangedAt: NOW });
    const old = tokenFor(user.id, new Date(NOW.getTime() - 60_000));
    expect((await get(buildApp(), "/any-user", `Bearer ${old}`)).status).toBe(401);
    const fresh = tokenFor(user.id, NOW);
    expect((await get(buildApp(), "/any-user", `Bearer ${fresh}`)).status).toBe(200);
  });

  it("gives the same body for every kind of 401", async () => {
    const inactive = await createUser({ isActive: false });
    const active = await createUser();
    const bodies = [
      (await get(buildApp(), "/any-user")).body,
      (await get(buildApp(), "/any-user", "Bearer not.a.token")).body,
      (await get(buildApp(), "/any-user", `Bearer ${tokenFor(inactive.id)}`)).body,
      (await get(buildApp(), "/any-user", `Bearer ${tokenFor(999999)}`)).body,
      (await get(buildApp(), "/any-user", `Bearer ${tokenFor(active.id, new Date(NOW.getTime() - 9 * 3600_000))}`)).body,
    ];
    for (const body of bodies) expect(body).toEqual(bodies[0]);
  });

  it("gives 503, not 401, when the database is down", async () => {
    const user = await createUser();
    const down: LoadUser = async () => {
      throw new Prisma.PrismaClientKnownRequestError("down", { code: "P1001", clientVersion: "6.19.3" });
    };
    const res = await get(buildApp({ loadUser: down }), "/any-user", `Bearer ${tokenFor(user.id)}`);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("SERVICE_UNAVAILABLE");
  });
});

describe("requirePasswordChanged", () => {
  it("blocks a user who must change the password, but not authenticate alone", async () => {
    const user = await createUser({ mustChangePassword: true });
    const header = `Bearer ${tokenFor(user.id)}`;
    const blocked = await get(buildApp(), "/password-changed", header);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
    expect((await get(buildApp(), "/any-user", header)).status).toBe(200);
  });

  it("lets a user through after the flag is cleared", async () => {
    const user = await createUser({ mustChangePassword: true });
    const header = `Bearer ${tokenFor(user.id)}`;
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: false } });
    expect((await get(buildApp(), "/password-changed", header)).status).toBe(200);
  });
});

describe("requireRole", () => {
  it("lets an admin in and keeps an employee out with 403", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const employee = await createUser({ role: "EMPLOYEE" });
    expect((await get(buildApp(), "/admin-only", `Bearer ${tokenFor(admin.id)}`)).status).toBe(200);
    const res = await get(buildApp(), "/admin-only", `Bearer ${tokenFor(employee.id)}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("takes the role from the database: a demoted admin loses access at once", async () => {
    const user = await createUser({ role: "ADMIN" });
    const header = `Bearer ${tokenFor(user.id)}`;
    expect((await get(buildApp(), "/admin-only", header)).status).toBe(200);
    await prisma.user.update({ where: { id: user.id }, data: { role: "EMPLOYEE" } });
    expect((await get(buildApp(), "/admin-only", header)).status).toBe(403);
  });

  it("checks the password rule before the role", async () => {
    const admin = await createUser({ role: "ADMIN", mustChangePassword: true });
    const res = await get(buildApp(), "/admin-only", `Bearer ${tokenFor(admin.id)}`);
    expect(res.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });
});
