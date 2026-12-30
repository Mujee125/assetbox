import type { Role } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { hashPassword } from "../src/utils/password";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";
import { TEST_BCRYPT_ROUNDS, testAppOptions } from "./helpers/testApp";
import { makeTestEnv } from "./helpers/testEnv";

const env = makeTestEnv();
const PASSWORD = "Correct-Horse-1";
const NEW_PASSWORD = "Brand-New-Pass-9";
const HOUR_MS = 60 * 60 * 1000;

let app: ReturnType<typeof createApp>;
let passwordHash: string;
let counter = 0;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD, TEST_BCRYPT_ROUNDS);
});

beforeEach(async () => {
  await resetDb();
  app = createApp(env, testAppOptions());
});

async function createUser(
  data: Partial<{ role: Role; isActive: boolean; mustChangePassword: boolean; passwordChangedAt: Date }> = {},
) {
  counter += 1;
  return prisma.user.create({
    data: { name: "Test User", email: `user${counter}@test.local`, passwordHash, passwordChangedAt: new Date(Date.now() - 60_000), ...data },
  });
}

// A real token, signed the same way the server signs them.
function tokenFor(userId: number, at: Date = new Date()) {
  return signToken({ userId, secret: env.JWT_SECRET, expiresIn: "8h", now: at });
}

function login(email: string, password: unknown) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function changePassword(token: string | null, body: unknown) {
  const req = request(app).post("/api/auth/change-password");
  if (token) req.set("Authorization", `Bearer ${token}`);
  return req.send(body as object);
}

describe("POST /api/auth/login", () => {
  it("logs in and returns a token and the public user", async () => {
    const user = await createUser({ role: "ADMIN" });
    const res = await login(user.email, PASSWORD);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: user.id,
      name: "Test User",
      email: user.email,
      role: "ADMIN",
      mustChangePassword: false,
    });
    // Nothing secret leaks into the answer.
    const text = JSON.stringify(res.body);
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("$2b$");
    // The answer must never be cached.
    expect(res.headers["cache-control"]).toContain("no-store");
  });

  it("returns a HS256 token with the user id as sub and an 8 hour life", async () => {
    const user = await createUser();
    const res = await login(user.email, PASSWORD);
    const decoded = jwt.decode(res.body.data.token, { complete: true });
    expect(decoded?.header.alg).toBe("HS256");
    const payload = decoded?.payload as { sub: string; iat: number; exp: number };
    expect(payload.sub).toBe(String(user.id));
    expect(payload.exp - payload.iat).toBe(8 * 60 * 60);
    expect(Math.abs(payload.iat - Date.now() / 1000)).toBeLessThan(5);
  });

  it("returns a token that works on /me", async () => {
    const user = await createUser();
    const res = await login(user.email, PASSWORD);
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${res.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(user.id);
  });

  it("accepts the email in other letter case and with spaces around it", async () => {
    const user = await createUser();
    const res = await login(`  ${user.email.toUpperCase()} `, PASSWORD);
    expect(res.status).toBe(200);
  });

  it("does not trim the password", async () => {
    const hash = await hashPassword(" spaced pass ", TEST_BCRYPT_ROUNDS);
    const user = await createUser();
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hash } });
    expect((await login(user.email, " spaced pass ")).status).toBe(200);
    expect((await login(user.email, "spaced pass")).status).toBe(401);
  });

  it("gives the same 401 for unknown email, wrong password and inactive user", async () => {
    const user = await createUser();
    const inactive = await createUser({ isActive: false });
    const unknown = await login("nobody@test.local", PASSWORD);
    const wrong = await login(user.email, "wrong-password-1");
    const off = await login(inactive.email, PASSWORD);
    for (const res of [unknown, wrong, off]) {
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    }
    expect(wrong.body.error).toEqual(unknown.body.error);
    expect(off.body.error).toEqual(unknown.body.error);
  });

  it("gives the generic 401 for passwords that can never match", async () => {
    const user = await createUser();
    const unusable = ["", "a".repeat(73), "é".repeat(37), "abc\u0000def"];
    for (const password of unusable) {
      const res = await login(user.email, password);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("rejects a bad body with a 400 field error", async () => {
    const user = await createUser();
    const bad: unknown[] = [
      { email: user.email },
      { password: PASSWORD },
      { email: "not-an-email", password: PASSWORD },
      { email: user.email, password: 12345 },
      { email: user.email, password: PASSWORD, role: "ADMIN" },
    ];
    for (const body of bad) {
      const res = await request(app)
        .post("/api/auth/login")
        .send(body as object);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("rejects a body that is not an object", async () => {
    const res = await request(app).post("/api/auth/login").send(["a", "b"]);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/auth/me", () => {
  it("returns the current user", async () => {
    const user = await createUser({ role: "ADMIN" });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenFor(user.id)}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: user.id,
      name: "Test User",
      email: user.email,
      role: "ADMIN",
      mustChangePassword: false,
    });
  });

  it("still works for a user who must change the password", async () => {
    const user = await createUser({ mustChangePassword: true });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenFor(user.id)}`);
    expect(res.status).toBe(200);
    expect(res.body.data.mustChangePassword).toBe(true);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 401 for an inactive user", async () => {
    const user = await createUser({ isActive: false });
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenFor(user.id)}`);
    expect(res.status).toBe(401);
  });
});

describe("POST /api/auth/change-password", () => {
  it("returns 401 without a token", async () => {
    const res = await changePassword(null, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it("returns 401 for an inactive user", async () => {
    const user = await createUser({ isActive: false });
    const res = await changePassword(tokenFor(user.id), { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it("returns 400 on currentPassword when it is wrong, and changes nothing", async () => {
    const user = await createUser();
    const res = await changePassword(tokenFor(user.id), { currentPassword: "wrong-password-1", newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details[0].path).toBe("currentPassword");
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.passwordHash).toBe(user.passwordHash);
  });

  it("returns 400 on newPassword when it equals the current one", async () => {
    const user = await createUser();
    const res = await changePassword(tokenFor(user.id), { currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe("newPassword");
  });

  it("returns 400 on newPassword when it is too short or longer than 72 bytes", async () => {
    const user = await createUser();
    for (const newPassword of ["short1", "a".repeat(73), "é".repeat(37)]) {
      const res = await changePassword(tokenFor(user.id), { currentPassword: PASSWORD, newPassword });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe("newPassword");
    }
  });

  it("rejects a missing field and an extra field", async () => {
    const user = await createUser();
    const bad = [
      { newPassword: NEW_PASSWORD },
      { currentPassword: PASSWORD },
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, role: "ADMIN" },
    ];
    for (const body of bad) {
      const res = await changePassword(tokenFor(user.id), body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("changes the password, clears the flag and returns a fresh token", async () => {
    const user = await createUser({ mustChangePassword: true });
    const res = await changePassword(tokenFor(user.id), { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.data.token).toBe("string");
    expect(res.body.data.user.mustChangePassword).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");

    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.mustChangePassword).toBe(false);
    expect(after.passwordHash).not.toBe(user.passwordHash);
    expect(after.passwordChangedAt.getTime()).toBeGreaterThan(user.passwordChangedAt.getTime());

    // The new password works, the old one does not.
    expect((await login(user.email, NEW_PASSWORD)).status).toBe(200);
    expect((await login(user.email, PASSWORD)).status).toBe(401);
  });

  it("accepts a new password of exactly 72 bytes", async () => {
    const user = await createUser();
    const newPassword = "é".repeat(36);
    const res = await changePassword(tokenFor(user.id), { currentPassword: PASSWORD, newPassword });
    expect(res.status).toBe(200);
    expect((await login(user.email, newPassword)).status).toBe(200);
  });

  it("makes the old token fail with 401 and the fresh token work", async () => {
    // Password changed 2 hours ago. The old token was issued 1 hour ago, so it is valid now.
    const user = await createUser({ passwordChangedAt: new Date(Date.now() - 2 * HOUR_MS) });
    const oldToken = tokenFor(user.id, new Date(Date.now() - HOUR_MS));
    const before = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`);
    expect(before.status).toBe(200);

    const res = await changePassword(oldToken, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(200);

    const old = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`);
    expect(old.status).toBe(401);
    const fresh = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${res.body.data.token}`);
    expect(fresh.status).toBe(200);
  });
});
