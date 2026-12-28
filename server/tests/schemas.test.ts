import { describe, expect, it } from "vitest";
import { idSchema, text, toSkipTake } from "../src/schemas/common";

describe("text()", () => {
  it("trims the value", () => {
    expect(text(20).parse("  hello  ")).toBe("hello");
  });

  it("rejects empty and whitespace-only values by default", () => {
    expect(text(20).safeParse("").success).toBe(false);
    expect(text(20).safeParse("   ").success).toBe(false);
  });

  it("allows empty when min is 0", () => {
    expect(text(20, { min: 0 }).parse("   ")).toBe("");
  });

  it("checks the max length after trimming", () => {
    expect(text(5).safeParse("  abcde  ").success).toBe(true);
    expect(text(5).safeParse("abcdef").success).toBe(false);
  });

  it("rejects the NUL character", () => {
    expect(text(20).safeParse("a\u0000b").success).toBe(false);
  });

  it("rejects new lines in single-line text", () => {
    expect(text(20).safeParse("a\nb").success).toBe(false);
  });

  it("allows new lines and tabs in multiline text", () => {
    expect(text(20, { multiline: true }).parse("a\nb\tc")).toBe("a\nb\tc");
  });

  it("rejects other control characters even in multiline text", () => {
    expect(text(20, { multiline: true }).safeParse("a\u0007b").success).toBe(false);
  });
});

describe("toSkipTake()", () => {
  it("turns page and pageSize into skip and take", () => {
    expect(toSkipTake({ page: 1, pageSize: 20 })).toEqual({ skip: 0, take: 20 });
    expect(toSkipTake({ page: 3, pageSize: 20 })).toEqual({ skip: 40, take: 20 });
  });
});

describe("idSchema", () => {
  it("accepts 1 to 2147483647 and nothing else", () => {
    expect(idSchema.safeParse(1).success).toBe(true);
    expect(idSchema.safeParse(2147483647).success).toBe(true);
    expect(idSchema.safeParse(0).success).toBe(false);
    expect(idSchema.safeParse(2147483648).success).toBe(false);
    expect(idSchema.safeParse(1.5).success).toBe(false);
    expect(idSchema.safeParse("5").success).toBe(false);
  });
});
