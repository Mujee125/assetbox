import jwt from "jsonwebtoken";
import { MAX_ID } from "../schemas/common";

const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86400 } as const;

/** "8h" becomes 28800 seconds. The format is already checked by parseEnv, this is a second safety net. */
export function parseExpiresIn(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value);
  const seconds = match
    ? Number(match[1]) * UNIT_SECONDS[match[2] as keyof typeof UNIT_SECONDS]
    : NaN;
  if (!Number.isSafeInteger(seconds) || seconds < 1) {
    throw new Error("Invalid token lifetime. Use a form like 8h, 30m or 7d.");
  }
  return seconds;
}

type SignOptions = {
  userId: number;
  secret: string;
  expiresIn: string;
  now?: Date;
};

/** HS256 token. iat and exp are written here in whole seconds, so tests can fix the time. */
export function signToken({ userId, secret, expiresIn, now = new Date() }: SignOptions): string {
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + parseExpiresIn(expiresIn);
  return jwt.sign({ sub: String(userId), iat, exp }, secret, { algorithm: "HS256" });
}

export type TokenClaims = { userId: number; iat: number };

/**
 * Returns the claims, or null for anything wrong: bad signature, wrong algorithm,
 * expired, missing exp or iat, or a sub that is not a plain id from 1 to 2147483647.
 */
export function verifyToken(token: string, secret: string, now: Date = new Date()): TokenClaims | null {
  let payload;
  try {
    payload = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      clockTimestamp: Math.floor(now.getTime() / 1000),
    });
  } catch {
    return null;
  }
  if (typeof payload !== "object" || payload === null) return null;
  const { sub, iat, exp } = payload;
  if (typeof sub !== "string" || !/^[1-9]\d{0,9}$/.test(sub)) return null;
  const userId = Number(sub);
  if (userId > MAX_ID) return null;
  if (typeof iat !== "number" || typeof exp !== "number") return null;
  return { userId, iat };
}

/**
 * True when the token was issued before the last password change.
 * iat is in seconds and passwordChangedAt has milliseconds, so compare whole seconds.
 * A token signed in the same second as the change is NOT stale (the fresh token must work).
 */
export function isTokenStale(iat: number, passwordChangedAt: Date): boolean {
  return iat < Math.floor(passwordChangedAt.getTime() / 1000);
}
