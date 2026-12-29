import { describe, expect, it } from "vitest";
import {
  checkNewPassword,
  createDummyHash,
  hashPassword,
  verifyPassword,
} from "../src/utils/password";

// Rounds 4 keeps the tests fast. Production uses BCRYPT_ROUNDS.
const ROUNDS = 4;

describe("checkNewPassword", () => {
  it.each([
    ["8 characters", "abcdefgh"],
    ["72 characters", "a".repeat(72)],
    ["spaces are kept, not trimmed", "  pass word  "],
    ["4 characters of 2 bytes = 8 bytes", "éééé"],
    ["36 characters of 2 bytes = 72 bytes", "é".repeat(36)],
    ["24 characters of 3 bytes = 72 bytes", "€".repeat(24)],
  ])("accepts %s", (_name, value) => {
    expect(checkNewPassword(value)).toBeNull();
  });

  it.each([
    ["empty", ""],
    ["7 characters", "abcdefg"],
    ["3 characters of 2 bytes = 6 bytes", "ééé"],
  ])("refuses %s as too short", (_name, value) => {
    expect(checkNewPassword(value)).toMatch(/at least 8/);
  });

  it.each([
    ["73 characters", "a".repeat(73)],
    ["37 characters of 2 bytes = 74 bytes", "é".repeat(37)],
    ["25 characters of 3 bytes = 75 bytes", "€".repeat(25)],
  ])("refuses %s as too long", (_name, value) => {
    expect(checkNewPassword(value)).toMatch(/at most 72 bytes/);
  });

  it("refuses a NUL character", () => {
    expect(checkNewPassword("abcdefgh\u0000")).toMatch(/not allowed/);
  });
});

describe("hashPassword and verifyPassword", () => {
  it("accepts the right password and refuses a wrong one", async () => {
    const hash = await hashPassword("correct-horse-1", ROUNDS);
    expect(await verifyPassword("correct-horse-1", hash)).toBe(true);
    expect(await verifyPassword("correct-horse-2", hash)).toBe(false);
  });

  it("uses bcrypt with the cost it was given", async () => {
    const hash = await hashPassword("correct-horse-1", ROUNDS);
    expect(hash.startsWith("$2b$04$")).toBe(true);
  });

  it("gives a different hash each time (random salt)", async () => {
    const a = await hashPassword("correct-horse-1", ROUNDS);
    const b = await hashPassword("correct-horse-1", ROUNDS);
    expect(a).not.toBe(b);
  });

  it("refuses to hash an unusable password", async () => {
    await expect(hashPassword("", ROUNDS)).rejects.toThrow();
    await expect(hashPassword("a".repeat(73), ROUNDS)).rejects.toThrow();
    await expect(hashPassword("abc\u0000defgh", ROUNDS)).rejects.toThrow();
  });

  it("an empty password never matches", async () => {
    const hash = await hashPassword("correct-horse-1", ROUNDS);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("a 73-byte password does not match a hash of its first 72 bytes", async () => {
    const hash = await hashPassword("a".repeat(72), ROUNDS);
    expect(await verifyPassword("a".repeat(72), hash)).toBe(true);
    expect(await verifyPassword("a".repeat(73), hash)).toBe(false);
  });

  it("a NUL character never matches the part before it", async () => {
    const hash = await hashPassword("correct-horse-1", ROUNDS);
    expect(await verifyPassword("correct-horse-1\u0000extra", hash)).toBe(false);
  });
});

describe("createDummyHash", () => {
  it("is a valid hash at the requested cost that no normal password matches", async () => {
    const dummy = await createDummyHash(ROUNDS);
    expect(dummy.startsWith("$2b$04$")).toBe(true);
    expect(await verifyPassword("DevAdmin!2026", dummy)).toBe(false);
  });
});
