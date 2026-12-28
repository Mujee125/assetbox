import { describe, it, expect } from "vitest";
import { parseEnv } from "../src/config/env";

const valid = {
  DATABASE_URL: "postgresql://user:pw@localhost:5434/assetbox",
  JWT_SECRET: "a".repeat(32),
  CLIENT_URL: "http://localhost:5173",
};

describe("parseEnv", () => {
  it("accepts the minimal valid setup and applies defaults", () => {
    const env = parseEnv(valid);
    expect(env.NODE_ENV).toBe("development");
    expect(env.PORT).toBe(4000);
    expect(env.JWT_EXPIRES_IN).toBe("8h");
    expect(env.BCRYPT_ROUNDS).toBe(12);
    expect(env.EMAIL_ENABLED).toBe(false);
    expect(env.OVERDUE_CRON).toBe("0 9 * * *");
    expect(env.OVERDUE_REPEAT_DAYS).toBe(3);
    expect(env.RUN_OVERDUE_ON_STARTUP).toBe(false);
  });

  it("treats an empty value as not set", () => {
    expect(parseEnv({ ...valid, PORT: "" }).PORT).toBe(4000);
  });

  it("lists every missing required variable", () => {
    expect(() => parseEnv({})).toThrow(
      /DATABASE_URL[\s\S]*JWT_SECRET[\s\S]*CLIENT_URL/,
    );
  });

  it("rejects a short JWT_SECRET and never prints its value", () => {
    const secret = "too-short-secret";
    let message = "";
    try {
      parseEnv({ ...valid, JWT_SECRET: secret });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("JWT_SECRET");
    expect(message).not.toContain(secret);
  });

  it("rejects a DATABASE_URL that is not PostgreSQL", () => {
    expect(() =>
      parseEnv({ ...valid, DATABASE_URL: "mysql://localhost/db" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("rejects a CLIENT_URL with a trailing slash or a path", () => {
    expect(() =>
      parseEnv({ ...valid, CLIENT_URL: "http://localhost:5173/" }),
    ).toThrow(/CLIENT_URL/);
    expect(() =>
      parseEnv({ ...valid, CLIENT_URL: "http://localhost:5173/app" }),
    ).toThrow(/CLIENT_URL/);
  });

  it("limits OVERDUE_REPEAT_DAYS to 1-30", () => {
    expect(() => parseEnv({ ...valid, OVERDUE_REPEAT_DAYS: "0" })).toThrow(
      /OVERDUE_REPEAT_DAYS/,
    );
    expect(() => parseEnv({ ...valid, OVERDUE_REPEAT_DAYS: "31" })).toThrow(
      /OVERDUE_REPEAT_DAYS/,
    );
    expect(
      parseEnv({ ...valid, OVERDUE_REPEAT_DAYS: "30" }).OVERDUE_REPEAT_DAYS,
    ).toBe(30);
  });

  it("limits BCRYPT_ROUNDS to 10-14", () => {
    expect(() => parseEnv({ ...valid, BCRYPT_ROUNDS: "9" })).toThrow(
      /BCRYPT_ROUNDS/,
    );
    expect(() => parseEnv({ ...valid, BCRYPT_ROUNDS: "15" })).toThrow(
      /BCRYPT_ROUNDS/,
    );
  });

  it("requires the SMTP settings only when EMAIL_ENABLED=true", () => {
    expect(() => parseEnv({ ...valid, EMAIL_ENABLED: "true" })).toThrow(
      /SMTP_HOST/,
    );
    const env = parseEnv({
      ...valid,
      EMAIL_ENABLED: "true",
      SMTP_HOST: "sandbox.smtp.mailtrap.io",
      SMTP_PORT: "2525",
      SMTP_USER: "user",
      SMTP_PASS: "pass",
      EMAIL_FROM: "assetbox@example.com",
    });
    expect(env.EMAIL_ENABLED).toBe(true);
    expect(env.SMTP_PORT).toBe(2525);
  });

  it("rejects an invalid EMAIL_FROM", () => {
    expect(() => parseEnv({ ...valid, EMAIL_FROM: "not-an-email" })).toThrow(
      /EMAIL_FROM/,
    );
  });
});
