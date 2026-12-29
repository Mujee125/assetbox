import bcrypt from "bcrypt";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/db/prisma";
import { createAuthService, type AuthService } from "../src/services/authService";
import { AppError } from "../src/utils/appError";
import { createDummyHash, hashPassword, verifyPassword } from "../src/utils/password";
import { isTokenStale, verifyToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";

const SECRET = "test-secret-test-secret-test-secret-123";
const NOW = new Date("2026-12-30T10:00:00.456Z");
const PASSWORD = "correct-horse-1";

let dummyHash: string;
let service: AuthService;
let counter = 0;

async function createUser(data: Partial<{ isActive: boolean; mustChangePassword: boolean }> = {}) {
  counter += 1;
  return prisma.user.create({
    data: {
      name: "Test User",
      email: `user${counter}@test.local`,
      passwordHash: await hashPassword(PASSWORD, 4),
      passwordChangedAt: new Date("2026-01-01T00:00:00.000Z"),
      ...data,
    },
  });
}

// Runs the call and returns the error it threw. Fails the test if nothing was thrown.
async function failure(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error("Expected the call to fail");
}

function shape(error: AppError) {
  return { code: error.code, status: error.status, message: error.message, details: error.details };
}

beforeAll(async () => {
  dummyHash = await createDummyHash(4);
});

beforeEach(async () => {
  await resetDb();
  service = createAuthService({ secret: SECRET, expiresIn: "8h", bcryptRounds: 4, dummyHash });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("login", () => {
  it("returns a token and exactly the five public fields", async () => {
    const user = await createUser();
    const result = await service.login(user.email, PASSWORD, NOW);
    expect(Object.keys(result.user).sort()).toEqual(["email", "id", "mustChangePassword", "name", "role"]);
    expect(result.user).toEqual({
      id: user.id,
      name: "Test User",
      email: user.email,
      role: "EMPLOYEE",
      mustChangePassword: false,
    });
    expect(JSON.stringify(result)).not.toContain("passwordHash");
    expect(verifyToken(result.token, SECRET, NOW)).toEqual({
      userId: user.id,
      iat: Math.floor(NOW.getTime() / 1000),
    });
  });

  it("reports mustChangePassword so the client can show the change-password page", async () => {
    const user = await createUser({ mustChangePassword: true });
    const result = await service.login(user.email, PASSWORD, NOW);
    expect(result.user.mustChangePassword).toBe(true);
  });

  it("gives the identical error for a wrong password, an unknown email and an inactive user", async () => {
    const active = await createUser();
    const inactive = await createUser({ isActive: false });
    const wrongPassword = shape(await failure(service.login(active.email, "wrong-password-1", NOW)));
    const unknownEmail = shape(await failure(service.login("nobody@test.local", PASSWORD, NOW)));
    const inactiveUser = shape(await failure(service.login(inactive.email, PASSWORD, NOW)));
    expect(wrongPassword.code).toBe("UNAUTHORIZED");
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail).toEqual(wrongPassword);
    expect(inactiveUser).toEqual(wrongPassword);
  });

  it("runs bcrypt for an unknown email and for an inactive user", async () => {
    const inactive = await createUser({ isActive: false });
    const spy = vi.spyOn(bcrypt, "compare");
    await failure(service.login("nobody@test.local", PASSWORD, NOW));
    expect(spy).toHaveBeenCalledTimes(1);
    await failure(service.login(inactive.email, PASSWORD, NOW));
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["an empty password", ""],
    ["a 73-byte password", "a".repeat(73)],
    ["a password with NUL", `${PASSWORD}\u0000`],
  ])("gives the generic 401 for %s and still runs bcrypt", async (_name, password) => {
    const user = await createUser();
    const spy = vi.spyOn(bcrypt, "compare");
    const error = await failure(service.login(user.email, password, NOW));
    expect(error.code).toBe("UNAUTHORIZED");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("getMe", () => {
  it("returns the five public fields", async () => {
    const user = await createUser();
    const me = await service.getMe(user.id);
    expect(Object.keys(me).sort()).toEqual(["email", "id", "mustChangePassword", "name", "role"]);
  });

  it("gives 401 for an unknown user", async () => {
    expect((await failure(service.getMe(999999))).code).toBe("UNAUTHORIZED");
  });
});

describe("changePassword", () => {
  const next = "new-password-9";

  it("gives 400 on currentPassword when it is wrong (never 401)", async () => {
    const user = await createUser();
    const error = await failure(
      service.changePassword(user.id, { currentPassword: "wrong-password-1", newPassword: next }, NOW),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.details).toEqual([{ path: "currentPassword", message: "Current password is incorrect." }]);
  });

  it("gives 400 on newPassword when it equals the current one", async () => {
    const user = await createUser();
    const error = await failure(
      service.changePassword(user.id, { currentPassword: PASSWORD, newPassword: PASSWORD }, NOW),
    );
    expect(error.status).toBe(400);
    expect(error.details).toEqual([
      { path: "newPassword", message: "New password must be different from the current password." },
    ]);
  });

  it.each([
    ["too short", "short"],
    ["over 72 bytes", "a".repeat(73)],
    ["containing NUL", "abcdefgh\u0000"],
  ])("refuses a new password that is %s, even without the schema", async (_name, newPassword) => {
    const user = await createUser();
    const error = await failure(service.changePassword(user.id, { currentPassword: PASSWORD, newPassword }, NOW));
    expect(error.status).toBe(400);
  });

  it("changes the password, clears the flag and sets passwordChangedAt", async () => {
    const user = await createUser({ mustChangePassword: true });
    const result = await service.changePassword(user.id, { currentPassword: PASSWORD, newPassword: next }, NOW);
    expect(result.user.mustChangePassword).toBe(false);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.mustChangePassword).toBe(false);
    expect(row.passwordChangedAt).toEqual(NOW);
    expect(await verifyPassword(next, row.passwordHash)).toBe(true);
    expect(await verifyPassword(PASSWORD, row.passwordHash)).toBe(false);
  });

  it("returns a fresh token that is accepted, while an older token is stale", async () => {
    const user = await createUser();
    const result = await service.changePassword(user.id, { currentPassword: PASSWORD, newPassword: next }, NOW);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    const fresh = verifyToken(result.token, SECRET, NOW);
    expect(fresh).not.toBeNull();
    expect(isTokenStale(fresh!.iat, row.passwordChangedAt)).toBe(false);

    const oldIat = Math.floor(NOW.getTime() / 1000) - 60;
    expect(isTokenStale(oldIat, row.passwordChangedAt)).toBe(true);
  });

  it("lets the user log in with the new password only", async () => {
    const user = await createUser();
    await service.changePassword(user.id, { currentPassword: PASSWORD, newPassword: next }, NOW);
    await expect(service.login(user.email, next, NOW)).resolves.toBeDefined();
    expect((await failure(service.login(user.email, PASSWORD, NOW))).code).toBe("UNAUTHORIZED");
  });

  it("lets only one of two simultaneous changes win", async () => {
    const user = await createUser();
    const results = await Promise.allSettled([
      service.changePassword(user.id, { currentPassword: PASSWORD, newPassword: "first-password-1" }, NOW),
      service.changePassword(user.id, { currentPassword: PASSWORD, newPassword: "second-password-2" }, NOW),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(rejected).toBeDefined();
    const reason = (rejected as PromiseRejectedResult).reason as AppError;
    expect(reason).toBeInstanceOf(AppError);
    expect([400, 409]).toContain(reason.status);
  });
});
