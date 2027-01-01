import { describe, expect, it } from "vitest";
import { parseId } from "./ids";

describe("parseId", () => {
  it.each([
    ["1", 1],
    ["42", 42],
    ["2147483647", 2147483647],
  ])("accepts %j", (raw, expected) => {
    expect(parseId(raw)).toBe(expected);
  });

  it.each(["", "0", "-1", "007", "1.5", "abc", "1e3", " 1", "1 ", "+1", "2147483648", "99999999999", "1/edit"])(
    "rejects %j",
    (raw) => {
      expect(parseId(raw)).toBeNull();
    },
  );

  it("rejects a missing value", () => {
    expect(parseId(undefined)).toBeNull();
  });
});
