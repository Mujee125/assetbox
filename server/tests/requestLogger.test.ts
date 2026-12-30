import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { setLogSink } from "../src/utils/logger";
import { hashPassword } from "../src/utils/password";
import { resetDb } from "./helpers/db";
import { TEST_BCRYPT_ROUNDS, testAppOptions } from "./helpers/testApp";
import { makeTestEnv } from "./helpers/testEnv";

const PASSWORD = "Correct-Horse-1";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let lines: string[];

beforeEach(async () => {
  await resetDb();
  lines = [];
  // The sink gets the level and the finished JSON line. Only the line is kept.
  setLogSink((_level, line) => {
    lines.push(line);
  });
});

afterEach(() => {
  setLogSink(null);
});

// The "request" log entries as objects.
function requestEntries() {
  return lines.map((line) => JSON.parse(line) as Record<string, unknown>).filter((entry) => entry.msg === "request");
}

describe("request logger and the user id", () => {
  it("logs the user id for a logged-in request, and never the email, token or password", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: "logger@test.local",
        passwordHash: await hashPassword(PASSWORD, TEST_BCRYPT_ROUNDS),
        passwordChangedAt: new Date(Date.now() - 60_000),
      },
    });
    const app = createApp(makeTestEnv(), testAppOptions({ logRequests: true }));

    const login = await request(app).post("/api/auth/login").send({ email: user.email, password: PASSWORD });
    const token = login.body.data.token as string;
    await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    await request(app).get("/api/auth/me");
    await wait(50);

    const entries = requestEntries();
    const loginEntry = entries.find((e) => e.path === "/api/auth/login");
    const meEntry = entries.find((e) => e.path === "/api/auth/me" && e.status === 200);
    const refusedEntry = entries.find((e) => e.path === "/api/auth/me" && e.status === 401);

    expect(meEntry?.userId).toBe(user.id);
    // Not logged in yet, or refused: there is no user id to log.
    expect(loginEntry).toBeDefined();
    expect(loginEntry).not.toHaveProperty("userId");
    expect(refusedEntry).toBeDefined();
    expect(refusedEntry).not.toHaveProperty("userId");

    const all = lines.join("\n");
    expect(all).not.toContain(user.email);
    expect(all).not.toContain(token);
    expect(all).not.toContain(PASSWORD);
  });
});
