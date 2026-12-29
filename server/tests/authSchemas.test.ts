import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema } from "../src/schemas/auth";

function messages(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return (result.error?.issues ?? []).map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

describe("loginSchema", () => {
  it("trims and lowercases the email", () => {
    const result = loginSchema.safeParse({ email: "  Admin@AssetBox.LOCAL ", password: "x" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("admin@assetbox.local");
  });

  it("keeps the password exactly as sent (no trim)", () => {
    const result = loginSchema.safeParse({ email: "a@b.co", password: "  spaced  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.password).toBe("  spaced  ");
  });

  it("lets an empty or very long password through (the service gives the generic 401)", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "a".repeat(500) }).success).toBe(true);
  });

  it.each([
    ["an extra field", { email: "a@b.co", password: "x", role: "ADMIN" }],
    ["a missing password", { email: "a@b.co" }],
    ["a missing email", { password: "x" }],
    ["a number as password", { email: "a@b.co", password: 123456 }],
    ["an array as password", { email: "a@b.co", password: ["x"] }],
    ["a malformed email", { email: "abc", password: "x" }],
    ["an empty email", { email: "", password: "x" }],
    ["an email over 254 characters", { email: `${"a".repeat(250)}@b.co`, password: "x" }],
  ])("refuses %s", (_name, body) => {
    expect(loginSchema.safeParse(body).success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  const valid = { currentPassword: "old-password", newPassword: "new-password-1" };

  it("accepts a valid body and keeps spaces", () => {
    const result = changePasswordSchema.safeParse({ ...valid, newPassword: "  new pass 1  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.newPassword).toBe("  new pass 1  ");
  });

  it("refuses an extra field", () => {
    expect(changePasswordSchema.safeParse({ ...valid, role: "ADMIN" }).success).toBe(false);
  });

  it("refuses missing fields", () => {
    expect(changePasswordSchema.safeParse({ newPassword: "new-password-1" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: "x" }).success).toBe(false);
  });

  it("refuses an empty current password with a field error", () => {
    const result = changePasswordSchema.safeParse({ ...valid, currentPassword: "" });
    expect(messages(result)).toEqual(["currentPassword: Required."]);
  });

  it("reports a short new password on newPassword", () => {
    const result = changePasswordSchema.safeParse({ ...valid, newPassword: "short" });
    expect(messages(result)).toEqual(["newPassword: Must be at least 8 characters."]);
  });

  it("counts bytes, not characters", () => {
    expect(changePasswordSchema.safeParse({ ...valid, newPassword: "é".repeat(36) }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ ...valid, newPassword: "é".repeat(37) }).success).toBe(false);
  });

  it("refuses a new password over 72 bytes and one with NUL", () => {
    expect(changePasswordSchema.safeParse({ ...valid, newPassword: "a".repeat(73) }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...valid, newPassword: "abcdefgh\u0000" }).success).toBe(false);
  });

  it("never puts the submitted password in an error message", () => {
    const result = changePasswordSchema.safeParse({ currentPassword: "", newPassword: "secret1" });
    expect(JSON.stringify(messages(result))).not.toContain("secret1");
  });
});
