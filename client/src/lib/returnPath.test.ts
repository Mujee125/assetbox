import { describe, expect, it } from "vitest";
import { isSafeReturnPath } from "./returnPath";

describe("isSafeReturnPath", () => {
  it.each([
    ["the root", "/"],
    ["a simple page", "/dashboard"],
    ["a nested page", "/assets/12"],
    ["a query string", "/assets?page=2&search=laptop"],
    ["a hash", "/assets#top"],
    ["a double slash that is not at the start", "/a//b"],
    ["a page that only starts like login", "/loginfo"],
    ["a page that only starts like login, with a dash", "/login-help"],
    ["a percent-encoded slash", "/%2F/page"],
    ["exactly 200 characters", `/${"a".repeat(199)}`],
  ])("accepts %s", (_name, path) => {
    expect(isSafeReturnPath(path)).toBe(true);
  });

  it.each([
    ["an empty string", ""],
    ["no leading slash", "dashboard"],
    ["a double slash", "//evil.com"],
    ["three slashes", "///evil.com"],
    ["slash and backslash", "/\\evil.com"],
    ["a backslash later in the path", "/ok\\path"],
    ["an https scheme", "https://evil.com"],
    ["a one-slash scheme", "http:/evil.com"],
    ["a javascript scheme", "javascript:alert(1)"],
    ["a data scheme", "data:text/html,x"],
    ["a tab after the slash", "/\t/evil.com"],
    ["a newline", "/\n/evil.com"],
    ["a carriage return", "/page\r\n"],
    ["a NUL character", "/page\u0000"],
    ["a DEL character", "/page\u007f"],
    ["a leading space", " /dashboard"],
    ["the login page", "/login"],
    ["the login page with a query", "/login?next=/assets"],
    ["the login page with a hash", "/login#x"],
    ["the login page with a trailing slash", "/login/"],
    ["201 characters", `/${"a".repeat(200)}`],
  ])("refuses %s", (_name, path) => {
    expect(isSafeReturnPath(path)).toBe(false);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a number", 123],
    ["an object", {}],
    ["an array", ["/dashboard"]],
  ])("refuses %s (not a string)", (_name, value) => {
    expect(isSafeReturnPath(value)).toBe(false);
  });
});
