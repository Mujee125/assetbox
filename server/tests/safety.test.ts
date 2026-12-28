import { describe, expect, it } from "vitest";
import { assertSafeSeedTarget, assertSafeTestTarget } from "../src/utils/safety";

function messageOf(fn: () => void): string {
  try {
    fn();
  } catch (error) {
    return (error as Error).message;
  }
  return "";
}

describe("assertSafeTestTarget", () => {
  it.each([
    "postgresql://postgres:pw@localhost:5434/assetbox_test",
    "postgres://u:p@127.0.0.1/assetbox_test",
    "postgresql://u:p@LOCALHOST/assetbox_test",
    "postgresql://u:p@localhost:5434/assetbox_test?schema=public",
  ])("allows %s", (url) => {
    expect(() => assertSafeTestTarget(url)).not.toThrow();
  });

  it.each([
    ["a remote host", "postgresql://u:p@db.example.com/assetbox_test"],
    ["'localhost' hidden in the password", "postgresql://u:localhost@evil.com/assetbox_test"],
    ["a remote host with a prod database", "postgresql://u:test123@neon-host/assetbox_prod"],
    ["a local database not ending in _test", "postgresql://u:p@localhost:5434/assetbox"],
    ["the perf database", "postgresql://u:p@localhost:5434/assetbox_perf"],
    ["a name that only contains _test", "postgresql://u:p@localhost:5434/assetbox_test_old"],
    ["a name that is only _test", "postgresql://u:p@localhost:5434/_test"],
    ["no database name", "postgresql://u:p@localhost:5434"],
    ["a host parameter", "postgresql://u:p@localhost/assetbox_test?host=evil.com"],
    ["a hostaddr parameter", "postgresql://u:p@localhost/assetbox_test?hostaddr=10.0.0.5"],
    ["an IPv6 address", "postgresql://u:p@[::1]/assetbox_test"],
    ["two hosts", "postgresql://u:p@localhost,evil.com/assetbox_test"],
    ["another protocol", "mysql://u:p@localhost/assetbox_test"],
    ["text that is not a URL", "not a url"],
    ["an empty string", ""],
  ])("refuses %s", (_name, url) => {
    expect(() => assertSafeTestTarget(url)).toThrow();
  });

  it("never puts the password or the URL in the message", () => {
    const message = messageOf(() => assertSafeTestTarget("postgresql://u:SECRETPW@evil.com/assetbox_test"));
    expect(message).not.toBe("");
    expect(message).not.toContain("SECRETPW");
    expect(message).not.toContain("postgresql://");
  });
});

describe("assertSafeSeedTarget", () => {
  it.each([
    "postgresql://u:p@localhost:5434/assetbox",
    "postgresql://u:p@127.0.0.1:5434/assetbox",
  ])("allows local %s without the flag", (url) => {
    expect(() => assertSafeSeedTarget(url, { allowRemote: false })).not.toThrow();
  });

  it("refuses a remote host without the flag", () => {
    expect(() => assertSafeSeedTarget("postgresql://u:p@db.neon.tech/assetbox", { allowRemote: false })).toThrow();
  });

  it("refuses 'localhost' hidden in the password", () => {
    expect(() => assertSafeSeedTarget("postgresql://u:localhost@evil.com/assetbox", { allowRemote: false })).toThrow();
  });

  it("refuses a host parameter even for a local-looking URL", () => {
    expect(() => assertSafeSeedTarget("postgresql://u:p@localhost/assetbox?host=evil.com", { allowRemote: false })).toThrow();
  });

  it("allows a remote host only when the flag is set", () => {
    expect(() => assertSafeSeedTarget("postgresql://u:p@db.neon.tech/assetbox", { allowRemote: true })).not.toThrow();
  });

  it("still refuses an invalid URL when the flag is set", () => {
    expect(() => assertSafeSeedTarget("not a url", { allowRemote: true })).toThrow();
  });

  it("never puts the password in the message", () => {
    const message = messageOf(() => assertSafeSeedTarget("postgresql://u:SECRETPW@evil.com/assetbox", { allowRemote: false }));
    expect(message).not.toBe("");
    expect(message).not.toContain("SECRETPW");
  });
});
