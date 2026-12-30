import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db/prisma";
import { createAdminUser, parseAdminEmail, parseAdminName } from "../src/services/adminService";
import { verifyPassword } from "../src/utils/password";
import { resetDb } from "./helpers/db";

const ROUNDS = 4; // fast hashing for tests
const GOOD = { name: "Ada Admin", email: "ada@example.com", password: "CorrectHorse!42", bcryptRounds: ROUNDS };

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe("createAdminUser", () => {
  it("creates an ADMIN who must change the password", async () => {
    const result = await createAdminUser(prisma, GOOD);
    expect(result.ok).toBe(true);
    const row = await prisma.user.findUniqueOrThrow({ where: { email: "ada@example.com" } });
    expect(row.role).toBe("ADMIN");
    expect(row.mustChangePassword).toBe(true);
    expect(row.isActive).toBe(true);
    expect(row.name).toBe("Ada Admin");
  });

  it("trims the name and normalizes the email", async () => {
    const result = await createAdminUser(prisma, { ...GOOD, name: "  Ada Admin  ", email: "  ADA@Example.COM " });
    expect(result).toMatchObject({ ok: true, user: { name: "Ada Admin", email: "ada@example.com" } });
  });

  it("stores a bcrypt hash that verifies, never the password", async () => {
    await createAdminUser(prisma, GOOD);
    const row = await prisma.user.findUniqueOrThrow({ where: { email: GOOD.email } });
    expect(row.passwordHash).not.toContain(GOOD.password);
    expect(row.passwordHash.startsWith("$2")).toBe(true);
    expect(await verifyPassword(GOOD.password, row.passwordHash)).toBe(true);
    expect(await verifyPassword("WrongPassword!1", row.passwordHash)).toBe(false);
  });

  it("does not trim the password", async () => {
    await createAdminUser(prisma, { ...GOOD, password: "  spaced out  " });
    const row = await prisma.user.findUniqueOrThrow({ where: { email: GOOD.email } });
    expect(await verifyPassword("  spaced out  ", row.passwordHash)).toBe(true);
    expect(await verifyPassword("spaced out", row.passwordHash)).toBe(false);
  });

  it("sets passwordChangedAt from the Node clock", async () => {
    const before = Date.now();
    await createAdminUser(prisma, GOOD);
    const after = Date.now();
    const row = await prisma.user.findUniqueOrThrow({ where: { email: GOOD.email } });
    expect(row.passwordChangedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(row.passwordChangedAt.getTime()).toBeLessThanOrEqual(after);
  });

  it("returns only id, name and email (no password, no hash)", async () => {
    const result = await createAdminUser(prisma, GOOD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.user).sort()).toEqual(["email", "id", "name"]);
    const text = JSON.stringify(result);
    expect(text).not.toContain(GOOD.password);
    expect(text).not.toContain("$2");
  });

  it("refuses a duplicate email and leaves the first user untouched", async () => {
    await createAdminUser(prisma, GOOD);
    const first = await prisma.user.findUniqueOrThrow({ where: { email: GOOD.email } });
    const again = await createAdminUser(prisma, { ...GOOD, name: "Other", password: "AnotherPass!77" });
    expect(again).toEqual({ ok: false, field: "email", message: "A user with this email already exists." });
    expect(await prisma.user.count()).toBe(1);
    const after = await prisma.user.findUniqueOrThrow({ where: { email: GOOD.email } });
    expect(after.passwordHash).toBe(first.passwordHash);
    expect(after.name).toBe("Ada Admin");
  });

  it("refuses a duplicate that differs only in case or spaces", async () => {
    await createAdminUser(prisma, GOOD);
    const again = await createAdminUser(prisma, { ...GOOD, email: "  ADA@EXAMPLE.COM " });
    expect(again).toMatchObject({ ok: false, field: "email" });
    expect(await prisma.user.count()).toBe(1);
  });

  it("refuses an email that an existing EMPLOYEE already uses", async () => {
    await prisma.user.create({ data: { name: "Eve", email: "ada@example.com", passwordHash: "x", role: "EMPLOYEE" } });
    const result = await createAdminUser(prisma, GOOD);
    expect(result).toMatchObject({ ok: false, field: "email" });
    const row = await prisma.user.findUniqueOrThrow({ where: { email: "ada@example.com" } });
    expect(row.role).toBe("EMPLOYEE");
  });

  it.each([
    ["empty name", { name: "" }, "name"],
    ["blank name", { name: "   " }, "name"],
    ["101-character name", { name: "a".repeat(101) }, "name"],
    ["bad email", { email: "not-an-email" }, "email"],
    ["empty email", { email: "" }, "email"],
    ["255-character email", { email: `${"a".repeat(245)}@example.com` }, "email"],
    ["7-byte password", { password: "abcdefg" }, "password"],
    ["73-byte password", { password: "a".repeat(73) }, "password"],
    ["multi-byte password over 72 bytes", { password: "é".repeat(37) }, "password"],
  ])("rejects %s and creates nobody", async (_label, change, field) => {
    const result = await createAdminUser(prisma, { ...GOOD, ...change });
    expect(result).toMatchObject({ ok: false, field });
    expect(await prisma.user.count()).toBe(0);
  });

  it("accepts a 72-byte password and a 100-character name", async () => {
    const result = await createAdminUser(prisma, { ...GOOD, name: "n".repeat(100), password: "a".repeat(72) });
    expect(result.ok).toBe(true);
  });
});

describe("parseAdminName and parseAdminEmail", () => {
  it("return the cleaned value or a message", () => {
    expect(parseAdminName("  Ada ")).toEqual({ ok: true, value: "Ada" });
    expect(parseAdminName("  ")).toMatchObject({ ok: false });
    expect(parseAdminEmail(" A@B.CO ")).toEqual({ ok: true, value: "a@b.co" });
    expect(parseAdminEmail("nope")).toMatchObject({ ok: false });
  });
});
