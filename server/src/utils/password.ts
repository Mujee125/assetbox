import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";

// bcrypt only reads the first 72 BYTES of a password. Characters like "é" use 2 bytes.
export const MIN_PASSWORD_BYTES = 8;
export const MAX_PASSWORD_BYTES = 72;

// Compared against the real hash when the login password cannot be used.
// This keeps the response time the same, and the result is always ignored.
const NOT_A_PASSWORD = "not-a-real-password-placeholder";

function byteLength(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

// bcrypt-safe: 1 to 72 bytes and no NUL character (bcrypt would stop reading at NUL).
function isHashable(password: string): boolean {
  const bytes = byteLength(password);
  return bytes >= 1 && bytes <= MAX_PASSWORD_BYTES && !password.includes("\u0000");
}

/** Rules for SETTING a password (8 to 72 bytes, no NUL). Returns an error message, or null when it is fine. */
export function checkNewPassword(password: string): string | null {
  if (password.includes("\u0000")) return "Contains characters that are not allowed.";
  const bytes = byteLength(password);
  if (bytes < MIN_PASSWORD_BYTES) return `Must be at least ${MIN_PASSWORD_BYTES} characters.`;
  if (bytes > MAX_PASSWORD_BYTES) {
    return `Must be at most ${MAX_PASSWORD_BYTES} bytes (some characters use more than one byte).`;
  }
  return null;
}

/** Rounds come from the caller (BCRYPT_ROUNDS in production, 4 in tests). */
export async function hashPassword(password: string, rounds: number): Promise<string> {
  if (!isHashable(password)) {
    throw new Error("Password cannot be hashed: it must be 1 to 72 bytes with no NUL character.");
  }
  return bcrypt.hash(password, rounds);
}

/**
 * Always runs one bcrypt compare. A password that is empty, over 72 bytes or
 * contains NUL is never passed to bcrypt, so it cannot match a hash of its first 72 bytes.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!isHashable(password)) {
    await bcrypt.compare(NOT_A_PASSWORD, hash);
    return false;
  }
  return bcrypt.compare(password, hash);
}

/** A hash of a random string at the same cost. Used when the login email is unknown. */
export async function createDummyHash(rounds: number): Promise<string> {
  return hashPassword(randomBytes(24).toString("hex"), rounds);
}
