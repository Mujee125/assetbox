import { describe, expect, it } from "vitest";
import { bcryptRoundsSchema } from "../src/config/env";

describe("bcryptRoundsSchema", () => {
  it("uses 12 when nothing is set", () => {
    expect(bcryptRoundsSchema.parse(undefined)).toBe(12);
  });

  it("accepts numbers from 10 to 14, also as text", () => {
    expect(bcryptRoundsSchema.parse("10")).toBe(10);
    expect(bcryptRoundsSchema.parse("14")).toBe(14);
    expect(bcryptRoundsSchema.parse(12)).toBe(12);
  });

  // An empty value is turned into "not set" by parseEnv before this schema runs.
  it.each(["9", "15", "abc", "12.5", "-1", ""])("rejects %j", (value) => {
    expect(bcryptRoundsSchema.safeParse(value).success).toBe(false);
  });
});
