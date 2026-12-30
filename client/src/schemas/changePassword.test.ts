import { describe, expect, it } from "vitest";
import { changePasswordSchema } from "./changePassword";

function paths(input: { currentPassword: string; newPassword: string; confirmPassword: string }) {
  const result = changePasswordSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => String(issue.path[0]));
}

const good = { currentPassword: "OldPassword!1", newPassword: "NewPassword!2", confirmPassword: "NewPassword!2" };

describe("changePasswordSchema", () => {
  it("accepts a valid change", () => {
    expect(changePasswordSchema.safeParse(good).success).toBe(true);
  });

  it("requires the current password", () => {
    expect(paths({ ...good, currentPassword: "" })).toContain("currentPassword");
  });

  it("rejects a new password shorter than 8 characters", () => {
    expect(paths({ ...good, newPassword: "1234567", confirmPassword: "1234567" })).toContain("newPassword");
    expect(changePasswordSchema.safeParse({ ...good, newPassword: "12345678", confirmPassword: "12345678" }).success).toBe(true);
  });

  it("counts bytes, not characters, for the 72 limit", () => {
    // "é" is 2 bytes: 36 of them are exactly 72 bytes, 37 are 74 bytes.
    const ok = "é".repeat(36);
    const tooLong = "é".repeat(37);
    expect(changePasswordSchema.safeParse({ ...good, newPassword: ok, confirmPassword: ok }).success).toBe(true);
    expect(paths({ ...good, newPassword: tooLong, confirmPassword: tooLong })).toContain("newPassword");
  });

  it("rejects a NUL character", () => {
    const bad = "Password\u0000123";
    expect(paths({ ...good, newPassword: bad, confirmPassword: bad })).toContain("newPassword");
  });

  it("does not trim the new password", () => {
    const spaces = "        ";
    expect(changePasswordSchema.safeParse({ ...good, newPassword: spaces, confirmPassword: spaces }).success).toBe(true);
  });

  it("rejects a confirmation that does not match", () => {
    expect(paths({ ...good, confirmPassword: "Different!3" })).toContain("confirmPassword");
  });

  it("rejects a new password equal to the current one", () => {
    const same = "SamePassword!1";
    expect(paths({ currentPassword: same, newPassword: same, confirmPassword: same })).toContain("newPassword");
  });
});
