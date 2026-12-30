import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { hashPassword } from "../src/utils/password";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";
import { TEST_BCRYPT_ROUNDS, testAppOptions } from "./helpers/testApp";
import { makeTestEnv, TEST_CLIENT_URL } from "./helpers/testEnv";

// Rate-limit tests live in their own file: every test builds a fresh app,
// so every test starts with fresh counters.
const env = makeTestEnv();
const PASSWORD = "Correct-Horse-1";
const NEW_PASSWORD = "Brand-New-Pass-9";
const WRONG = "wrong-password-1";
const LIMIT = 10;

type App = ReturnType<typeof createApp>;

let app: App;
let passwordHash: string;
let counter = 0;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD, TEST_BCRYPT_ROUNDS);
});

beforeEach(async () => {
  await resetDb();
  app = createApp(env, testAppOptions());
});

async function createUser() {
  counter += 1;
  return prisma.user.create({
    data: { name: "Test User", email: `user${counter}@test.local`, passwordHash, passwordChangedAt: new Date(Date.now() - 60_000) },
  });
}

function tokenFor(userId: number) {
  return signToken({ userId, secret: env.JWT_SECRET, expiresIn: "8h", now: new Date() });
}

// The IP is set by hand, so each test controls which "client" is calling.
function login(target: App, email: string, password: string, ip = "10.0.0.1") {
  return request(target).post("/api/auth/login").set("X-Forwarded-For", ip).send({ email, password });
}

async function failLogins(target: App, email: string, count: number, ip = "10.0.0.1") {
  for (let i = 0; i < count; i += 1) {
    expect((await login(target, email, WRONG, ip)).status).toBe(401);
  }
}

function changePassword(target: App, token: string | null, currentPassword: string, newPassword = NEW_PASSWORD) {
  const req = request(target).post("/api/auth/change-password");
  if (token) req.set("Authorization", `Bearer ${token}`);
  return req.send({ currentPassword, newPassword });
}

async function failChanges(target: App, token: string, count: number) {
  for (let i = 0; i < count; i += 1) {
    expect((await changePassword(target, token, WRONG)).status).toBe(400);
  }
}

function expectRateLimited(res: request.Response) {
  expect(res.status).toBe(429);
  expect(res.body.success).toBe(false);
  expect(res.body.error.code).toBe("RATE_LIMITED");
}

describe("login limiter", () => {
  it("allows 10 failed logins, then answers 429 even for the right password", async () => {
    const user = await createUser();
    await failLogins(app, user.email, LIMIT);
    expectRateLimited(await login(app, user.email, WRONG));
    expectRateLimited(await login(app, user.email, PASSWORD));
  });

  it("does not count successful logins (12 in a row are fine)", async () => {
    const user = await createUser();
    for (let i = 0; i < 12; i += 1) {
      expect((await login(app, user.email, PASSWORD)).status).toBe(200);
    }
  });

  it("neither counts nor resets on a success", async () => {
    const user = await createUser();
    await failLogins(app, user.email, 9);
    expect((await login(app, user.email, PASSWORD)).status).toBe(200);
    // The 10th failure is still allowed, the 11th request is blocked.
    expect((await login(app, user.email, WRONG)).status).toBe(401);
    expectRateLimited(await login(app, user.email, WRONG));
  });

  it("counts unknown emails and bad bodies as failures too", async () => {
    const user = await createUser();
    for (let i = 0; i < 5; i += 1) {
      expect((await login(app, `nobody${i}@test.local`, WRONG)).status).toBe(401);
    }
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post("/api/auth/login").set("X-Forwarded-For", "10.0.0.1").send({ email: "bad" });
      expect(res.status).toBe(400);
    }
    expectRateLimited(await login(app, user.email, PASSWORD));
  });

  it("counts per IP address", async () => {
    const user = await createUser();
    await failLogins(app, user.email, LIMIT, "10.0.0.1");
    expectRateLimited(await login(app, user.email, WRONG, "10.0.0.1"));
    expect((await login(app, user.email, PASSWORD, "10.0.0.2")).status).toBe(200);
  });

  it("starts at zero in a fresh app", async () => {
    const user = await createUser();
    await failLogins(app, user.email, LIMIT);
    expectRateLimited(await login(app, user.email, WRONG));
    const fresh = createApp(env, testAppOptions());
    expect((await login(fresh, user.email, PASSWORD)).status).toBe(200);
  });

  it("never counts preflight (OPTIONS) requests", async () => {
    const user = await createUser();
    for (let i = 0; i < 15; i += 1) {
      const res = await request(app)
        .options("/api/auth/login")
        .set("X-Forwarded-For", "10.0.0.1")
        .set("Origin", TEST_CLIENT_URL)
        .set("Access-Control-Request-Method", "POST");
      expect(res.status).toBe(204);
    }
    // Exactly 10 failures are still allowed afterwards.
    await failLogins(app, user.email, LIMIT);
    expectRateLimited(await login(app, user.email, WRONG));
  });
});

describe("change-password limiter", () => {
  it("allows 10 wrong current passwords, then answers 429 even for the right one", async () => {
    const user = await createUser();
    const token = tokenFor(user.id);
    await failChanges(app, token, LIMIT);
    expectRateLimited(await changePassword(app, token, WRONG));
    expectRateLimited(await changePassword(app, token, PASSWORD));
    // The password did not change.
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.passwordHash).toBe(user.passwordHash);
  });

  it("counts per user, not for everyone", async () => {
    const first = await createUser();
    const second = await createUser();
    await failChanges(app, tokenFor(first.id), LIMIT);
    expectRateLimited(await changePassword(app, tokenFor(first.id), WRONG));
    expect((await changePassword(app, tokenFor(second.id), PASSWORD)).status).toBe(200);
  });

  it("is separate from the login limiter (both directions)", async () => {
    const user = await createUser();
    // Login limiter used up: change-password still works.
    await failLogins(app, user.email, LIMIT);
    expectRateLimited(await login(app, user.email, WRONG));
    expect((await changePassword(app, tokenFor(user.id), PASSWORD)).status).toBe(200);

    // Change-password limiter used up (other user, other IP): login still works.
    const other = await createUser();
    await failChanges(app, tokenFor(other.id), LIMIT);
    expectRateLimited(await changePassword(app, tokenFor(other.id), WRONG));
    expect((await login(app, other.email, PASSWORD, "10.0.0.9")).status).toBe(200);
  });

  it("is not used up by requests without a valid token", async () => {
    const user = await createUser();
    for (let i = 0; i < 15; i += 1) {
      expect((await changePassword(app, null, WRONG)).status).toBe(401);
      expect((await changePassword(app, "not-a-token", WRONG)).status).toBe(401);
    }
    expect((await changePassword(app, tokenFor(user.id), WRONG)).status).toBe(400);
  });

  it("does not count a successful change", async () => {
    const user = await createUser();
    await failChanges(app, tokenFor(user.id), 9);
    const ok = await changePassword(app, tokenFor(user.id), PASSWORD);
    expect(ok.status).toBe(200);
    // The success was not counted: one more failure is allowed, the next is blocked.
    const fresh = ok.body.data.token as string;
    expect((await changePassword(app, fresh, WRONG)).status).toBe(400);
    expectRateLimited(await changePassword(app, fresh, WRONG));
  });
});
