import { describe, expect, it } from "vitest";
import { formatDateOnly, todayPkt } from "./dates";

describe("formatDateOnly", () => {
  it("formats a normal date as DD Mon YYYY", () => {
    expect(formatDateOnly("2026-01-02")).toBe("02 Jan 2026");
    expect(formatDateOnly("2026-07-15")).toBe("15 Jul 2026");
  });

  it("handles the first and last day of a year", () => {
    expect(formatDateOnly("2026-01-01")).toBe("01 Jan 2026");
    expect(formatDateOnly("2026-12-31")).toBe("31 Dec 2026");
  });

  it("uses every month name", () => {
    const names = Array.from({ length: 12 }, (_, index) =>
      formatDateOnly(`2026-${String(index + 1).padStart(2, "0")}-10`).split(" ")[1],
    );
    expect(names).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
  });

  it("accepts a leap day only in a leap year", () => {
    expect(formatDateOnly("2024-02-29")).toBe("29 Feb 2024");
    expect(formatDateOnly("2026-02-29")).toBe("2026-02-29");
  });

  it("returns a value that is not a real calendar date unchanged", () => {
    expect(formatDateOnly("2026-02-31")).toBe("2026-02-31");
    expect(formatDateOnly("2026-13-01")).toBe("2026-13-01");
    expect(formatDateOnly("2026-00-10")).toBe("2026-00-10");
    expect(formatDateOnly("2026-04-31")).toBe("2026-04-31");
  });

  it("returns a value with the wrong shape unchanged", () => {
    expect(formatDateOnly("")).toBe("");
    expect(formatDateOnly("2026-1-2")).toBe("2026-1-2");
    expect(formatDateOnly("02/01/2026")).toBe("02/01/2026");
    expect(formatDateOnly("2026-01-02T00:00:00.000Z")).toBe("2026-01-02T00:00:00.000Z");
    expect(formatDateOnly("not a date")).toBe("not a date");
  });

  it("does not let JavaScript map years 0 to 99 to 19xx", () => {
    expect(formatDateOnly("0000-01-01")).toBe("0000-01-01");
  });
});

describe("todayPkt", () => {
  it("is still the same day one second before PKT midnight", () => {
    // 18:59:59 UTC = 23:59:59 PKT
    expect(todayPkt(new Date("2026-01-01T18:59:59.000Z"))).toBe("2026-01-01");
  });

  it("is the next day exactly at PKT midnight", () => {
    // 19:00:00 UTC = 00:00:00 PKT the next day
    expect(todayPkt(new Date("2026-01-01T19:00:00.000Z"))).toBe("2026-01-02");
  });

  it("differs from the UTC date between 00:00 and 05:00 PKT (why toISOString is wrong)", () => {
    const now = new Date("2026-01-01T20:00:00.000Z"); // 01:00 PKT on 2 Jan
    expect(now.toISOString().slice(0, 10)).toBe("2026-01-01");
    expect(todayPkt(now)).toBe("2026-01-02");
  });

  it("rolls over the end of a year", () => {
    expect(todayPkt(new Date("2026-12-31T18:59:59.000Z"))).toBe("2026-12-31");
    expect(todayPkt(new Date("2026-12-31T19:00:00.000Z"))).toBe("2027-01-01");
  });

  it("rolls over a leap day and a normal end of February", () => {
    expect(todayPkt(new Date("2024-02-28T19:00:00.000Z"))).toBe("2024-02-29");
    expect(todayPkt(new Date("2024-02-29T19:00:00.000Z"))).toBe("2024-03-01");
    expect(todayPkt(new Date("2026-02-28T19:00:00.000Z"))).toBe("2026-03-01");
  });

  it("returns YYYY-MM-DD when called without an argument", () => {
    expect(todayPkt()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
