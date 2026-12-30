import { describe, expect, it } from "vitest";
import { loginSchema } from "./auth";

describe("loginSchema", () => {
  it("accepts a normal login and trims the email", () => {
    const result = loginSchema.safeParse({ email: "  user@example.com  ", password: "secret" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("user@example.com");
  });

  it("does not trim the password", () => {
    const result = loginSchema.safeParse({ email: "user@example.com", password: "  pw  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.password).toBe("  pw  ");
  });

  it("rejects an empty or blank email", () => {
    expect(loginSchema.safeParse({ email: "", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "   ", password: "x" }).success).toBe(false);
  });

  it("rejects an email without a valid format", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
  });

  it("rejects an email longer than 254 characters", () => {
    const email = `${"a".repeat(250)}@example.com`;
    expect(loginSchema.safeParse({ email, password: "x" }).success).toBe(false);
  });

  it("rejects an empty password", () => {
    expect(loginSchema.safeParse({ email: "user@example.com", password: "" }).success).toBe(false);
  });
});
