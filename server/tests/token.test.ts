import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { isTokenStale, parseExpiresIn, signToken, verifyToken } from "../src/utils/token";

const SECRET = "test-secret-test-secret-test-secret-123";
const NOW = new Date("2026-12-30T10:00:00.456Z");
const NOW_S = Math.floor(NOW.getTime() / 1000);

// Signs a token directly, so tests can build tokens that signToken would never make.
function forge(claims: object, secret = SECRET, algorithm: "HS256" | "HS512" = "HS256") {
  return jwt.sign(claims, secret, { algorithm });
}

function base64url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

describe("parseExpiresIn", () => {
  it.each([
    ["15s", 15],
    ["30m", 1800],
    ["8h", 28800],
    ["7d", 604800],
  ])("turns %s into %i seconds", (value, seconds) => {
    expect(parseExpiresIn(value)).toBe(seconds);
  });

  it.each(["", "8", "h", "8 h", "-8h", "8H", "0h", "1.5h", "8w"])("refuses %j", (value) => {
    expect(() => parseExpiresIn(value)).toThrow();
  });
});

describe("signToken", () => {
  it("uses the iat we give it (proves jsonwebtoken keeps an explicit iat)", () => {
    const token = signToken({ userId: 5, secret: SECRET, expiresIn: "8h", now: NOW });
    const decoded = jwt.decode(token) as Record<string, unknown>;
    expect(decoded.iat).toBe(NOW_S);
    expect(decoded.exp).toBe(NOW_S + 28800);
    expect(decoded.sub).toBe("5");
  });

  it("signs with HS256", () => {
    const token = signToken({ userId: 5, secret: SECRET, expiresIn: "8h", now: NOW });
    const header = jwt.decode(token, { complete: true })?.header;
    expect(header?.alg).toBe("HS256");
  });
});

describe("verifyToken", () => {
  it("accepts a valid token and returns the id and iat", () => {
    const token = signToken({ userId: 42, secret: SECRET, expiresIn: "8h", now: NOW });
    expect(verifyToken(token, SECRET, NOW)).toEqual({ userId: 42, iat: NOW_S });
  });

  it.each(["1", "2147483647"])("accepts the edge id %s", (sub) => {
    const token = forge({ sub, iat: NOW_S, exp: NOW_S + 3600 });
    expect(verifyToken(token, SECRET, NOW)?.userId).toBe(Number(sub));
  });

  it("refuses an expired token", () => {
    const token = signToken({ userId: 5, secret: SECRET, expiresIn: "8h", now: NOW });
    const nineHoursLater = new Date(NOW.getTime() + 9 * 3600 * 1000);
    expect(verifyToken(token, SECRET, nineHoursLater)).toBeNull();
  });

  it("refuses a token signed with another secret", () => {
    const token = forge({ sub: "5", iat: NOW_S, exp: NOW_S + 3600 }, "another-secret-another-secret-123456");
    expect(verifyToken(token, SECRET, NOW)).toBeNull();
  });

  it("refuses alg none", () => {
    const token = `${base64url({ alg: "none", typ: "JWT" })}.${base64url({ sub: "5", iat: NOW_S, exp: NOW_S + 3600 })}.`;
    expect(verifyToken(token, SECRET, NOW)).toBeNull();
  });

  it("refuses HS512 even with the right secret", () => {
    const token = forge({ sub: "5", iat: NOW_S, exp: NOW_S + 3600 }, SECRET, "HS512");
    expect(verifyToken(token, SECRET, NOW)).toBeNull();
  });

  it.each(["abc", "0", "-1", "1.5", "1e3", "007", "", " 5", "99999999999", "2147483648"])(
    "refuses sub %j",
    (sub) => {
      const token = forge({ sub, iat: NOW_S, exp: NOW_S + 3600 });
      expect(verifyToken(token, SECRET, NOW)).toBeNull();
    },
  );

  it("refuses a missing sub", () => {
    expect(verifyToken(forge({ iat: NOW_S, exp: NOW_S + 3600 }), SECRET, NOW)).toBeNull();
  });

  it("refuses a sub that is a number, not a string", () => {
    expect(verifyToken(forge({ sub: 5, iat: NOW_S, exp: NOW_S + 3600 }), SECRET, NOW)).toBeNull();
  });

  it("refuses a token with no expiry", () => {
    expect(verifyToken(forge({ sub: "5", iat: NOW_S }), SECRET, NOW)).toBeNull();
  });

  it.each(["", "abc", "a.b.c", "Bearer abc", "...", "x".repeat(2000)])("refuses malformed %j", (token) => {
    expect(verifyToken(token, SECRET, NOW)).toBeNull();
  });
});

describe("isTokenStale", () => {
  const changedAt = new Date("2026-12-30T10:00:00.900Z");

  it("treats a token from before the change as stale", () => {
    expect(isTokenStale(NOW_S - 60, changedAt)).toBe(true);
    expect(isTokenStale(NOW_S - 1, changedAt)).toBe(true);
  });

  it("does not reject the fresh token signed in the same second as the change", () => {
    const fresh = signToken({ userId: 5, secret: SECRET, expiresIn: "8h", now: changedAt });
    const claims = verifyToken(fresh, SECRET, changedAt);
    expect(claims).not.toBeNull();
    expect(isTokenStale(claims!.iat, changedAt)).toBe(false);
  });

  it("accepts a token issued after the change", () => {
    expect(isTokenStale(NOW_S + 5, changedAt)).toBe(false);
  });
});
