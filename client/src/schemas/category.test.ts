import { describe, expect, it } from "vitest";
import { categoryFormSchema } from "./category";

function firstMessage(name: string): string | null {
  const result = categoryFormSchema.safeParse({ name });
  return result.success ? null : (result.error.issues[0]?.message ?? "");
}

describe("categoryFormSchema", () => {
  it("trims the name", () => {
    const result = categoryFormSchema.safeParse({ name: "  Laptops  " });
    expect(result.success && result.data.name).toBe("Laptops");
  });

  it("keeps spaces inside the name", () => {
    expect(firstMessage("Office chairs")).toBeNull();
  });

  it("refuses empty and blank names", () => {
    expect(firstMessage("")).toBe("Required.");
    expect(firstMessage("   ")).toBe("Required.");
  });

  it("accepts 100 characters and refuses 101", () => {
    expect(firstMessage("a".repeat(100))).toBeNull();
    expect(firstMessage("a".repeat(101))).toBe("Must be at most 100 characters.");
  });

  it("counts the length after trimming", () => {
    expect(firstMessage(`  ${"a".repeat(100)}  `)).toBeNull();
  });

  it.each(["a\u0000b", "a\nb", "a\tb"])("refuses control characters (%j)", (name) => {
    expect(firstMessage(name)).toBe("Contains characters that are not allowed.");
  });

  it("accepts accents", () => {
    expect(firstMessage("Écrans")).toBeNull();
  });
});
