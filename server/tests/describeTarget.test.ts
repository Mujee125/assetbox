import { describe, expect, it } from "vitest";
import { describeTarget, isHostConfirmed } from "../src/utils/safety";

describe("describeTarget", () => {
  it("marks localhost and 127.0.0.1 as local", () => {
    expect(describeTarget("postgresql://u:p@localhost:5434/assetbox")).toEqual({
      host: "localhost",
      database: "assetbox",
      isLocal: true,
    });
    expect(describeTarget("postgres://u:p@127.0.0.1/assetbox_test").isLocal).toBe(true);
  });

  it("marks any other host as remote and lowercases it", () => {
    const target = describeTarget("postgresql://user:secret@Example-Host.invalid/neondb?sslmode=require");
    expect(target).toEqual({ host: "example-host.invalid", database: "neondb", isLocal: false });
  });

  it("does not treat a look-alike host as local", () => {
    expect(describeTarget("postgresql://u:p@localhost.evil.invalid/db").isLocal).toBe(false);
    expect(describeTarget("postgresql://u:p@[::1]/db").isLocal).toBe(false);
  });

  it("never returns the password", () => {
    const target = describeTarget("postgresql://user:s3cretValue@example.invalid/db");
    expect(JSON.stringify(target)).not.toContain("s3cretValue");
  });

  it.each([
    ["not a url", "not a url"],
    ["wrong protocol", "mysql://u:s3cretValue@example.invalid/db"],
    ["host parameter", "postgresql://u:s3cretValue@example.invalid/db?host=localhost"],
    ["missing database", "postgresql://u:s3cretValue@example.invalid"],
  ])("refuses a bad URL (%s) without leaking the password", (_name, url) => {
    let message = "";
    try {
      describeTarget(url);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/^Refusing to continue/);
    expect(message).not.toContain("s3cretValue");
  });
});

describe("isHostConfirmed", () => {
  it("accepts only the exact host name", () => {
    expect(isHostConfirmed("example.invalid", "example.invalid")).toBe(true);
    expect(isHostConfirmed("Example.invalid", "example.invalid")).toBe(false);
    expect(isHostConfirmed(" example.invalid", "example.invalid")).toBe(false);
    expect(isHostConfirmed("example.invalid ", "example.invalid")).toBe(false);
    expect(isHostConfirmed("example", "example.invalid")).toBe(false);
    expect(isHostConfirmed("yes", "example.invalid")).toBe(false);
  });

  it("never accepts an empty answer", () => {
    expect(isHostConfirmed("", "example.invalid")).toBe(false);
    expect(isHostConfirmed("", "")).toBe(false);
  });
});
