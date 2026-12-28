import { describe, expect, it } from "vitest";
import { AppError } from "../src/utils/appError";
import {
  assertDueDateInRange,
  endOfDayPKT,
  formatDateOnly,
  isFutureDateOnly,
  parseDateOnly,
  parseDueDate,
  pktDayDiff,
  startOfPktDay,
  todayPKT,
} from "../src/utils/dates";

const at = (iso: string) => new Date(iso);
const day = (value: string) => parseDateOnly(value) as Date;

function errorOf(fn: () => void): AppError | undefined {
  try {
    fn();
  } catch (error) {
    return error as AppError;
  }
  return undefined;
}

describe("parseDateOnly", () => {
  it("parses a valid date to UTC midnight", () => {
    expect(parseDateOnly("2026-01-15")?.toISOString()).toBe("2026-01-15T00:00:00.000Z");
  });

  it("accepts a leap day only in a leap year", () => {
    expect(parseDateOnly("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(parseDateOnly("2026-02-29")).toBeNull();
    expect(parseDateOnly("2100-02-29")).toBeNull();
  });

  it.each([
    "2026-02-31",
    "2026-13-01",
    "2026-00-10",
    "2026-01-00",
    "2026-1-5",
    "26-01-15",
    "2026-01-15T00:00:00Z",
    " 2026-01-15",
    "2026-01-15 ",
    "2026-01-15\n",
    "",
    "not a date",
    "0000-01-01",
  ])("rejects %j", (value) => {
    expect(parseDateOnly(value)).toBeNull();
  });
});

describe("formatDateOnly", () => {
  it("pads month and day", () => {
    expect(formatDateOnly(new Date(Date.UTC(2026, 0, 5)))).toBe("2026-01-05");
  });

  it("round trips with parseDateOnly", () => {
    expect(formatDateOnly(day("2026-12-31"))).toBe("2026-12-31");
  });
});

describe("todayPKT", () => {
  it("is still yesterday one second before PKT midnight", () => {
    expect(todayPKT(at("2026-01-14T18:59:59Z"))).toBe("2026-01-14");
  });

  it("is the next day exactly at PKT midnight", () => {
    expect(todayPKT(at("2026-01-14T19:00:00Z"))).toBe("2026-01-15");
  });

  it("differs from the UTC date late in the PKT day", () => {
    expect(todayPKT(at("2026-01-14T23:30:00Z"))).toBe("2026-01-15");
  });
});

describe("startOfPktDay", () => {
  it("returns 00:00 PKT of the same PKT day", () => {
    expect(startOfPktDay(at("2026-01-14T19:00:00Z")).toISOString()).toBe("2026-01-14T19:00:00.000Z");
    expect(startOfPktDay(at("2026-01-14T18:59:59Z")).toISOString()).toBe("2026-01-13T19:00:00.000Z");
  });
});

describe("endOfDayPKT", () => {
  it("is 23:59:59 PKT, which is 18:59:59 UTC the same date", () => {
    expect(endOfDayPKT(day("2026-01-15")).toISOString()).toBe("2026-01-15T18:59:59.000Z");
  });

  it("is still the same PKT day, and one second later is the next day", () => {
    const end = endOfDayPKT(day("2026-01-15"));
    expect(todayPKT(end)).toBe("2026-01-15");
    expect(todayPKT(new Date(end.getTime() + 1000))).toBe("2026-01-16");
  });
});

describe("pktDayDiff", () => {
  it("counts one second across PKT midnight as 1 day", () => {
    expect(pktDayDiff(at("2026-01-14T18:59:59Z"), at("2026-01-14T19:00:00Z"))).toBe(1);
  });

  it("is negative when the second date is earlier", () => {
    expect(pktDayDiff(at("2026-01-14T19:00:00Z"), at("2026-01-14T18:59:59Z"))).toBe(-1);
  });

  it("is 0 inside one PKT day", () => {
    expect(pktDayDiff(at("2026-01-14T19:00:00Z"), at("2026-01-15T18:59:59Z"))).toBe(0);
  });

  it("counts whole days, ignoring the time of day", () => {
    expect(pktDayDiff(at("2026-01-01T10:00:00Z"), at("2026-01-11T03:00:00Z"))).toBe(10);
  });
});

describe("parseDueDate", () => {
  it("builds 23:59:59 PKT", () => {
    expect(parseDueDate("2026-01-15").toISOString()).toBe("2026-01-15T18:59:59.000Z");
  });

  it.each(["2026-02-31", "", "tomorrow", "2026-01-15T10:00:00Z"])("rejects %j with a 400 on dueDate", (value) => {
    const error = errorOf(() => parseDueDate(value));
    expect(error).toBeInstanceOf(AppError);
    expect(error?.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(error?.details)).toContain("dueDate");
  });
});

describe("assertDueDateInRange", () => {
  const now = at("2026-01-14T10:00:00Z"); // 15:00 PKT on 14 January

  it("allows today", () => {
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2026-01-14"), now, now))).toBeUndefined();
  });

  it("rejects yesterday", () => {
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2026-01-13"), now, now))?.code).toBe("VALIDATION_ERROR");
  });

  it("uses the PKT date, not the UTC date, for 'today'", () => {
    const lateNow = at("2026-01-14T19:30:00Z"); // already 15 January in PKT
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2026-01-14"), lateNow, lateNow))?.code).toBe("VALIDATION_ERROR");
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2026-01-15"), lateNow, lateNow))).toBeUndefined();
  });

  it("allows exactly 365 days after checkout and rejects 366", () => {
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2027-01-14"), now, now))).toBeUndefined();
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2027-01-15"), now, now))?.code).toBe("VALIDATION_ERROR");
  });

  it("measures the 365 days from the original checkout date when extending", () => {
    const checkout = at("2026-01-01T10:00:00Z");
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2027-01-01"), checkout, now))).toBeUndefined();
    expect(errorOf(() => assertDueDateInRange(parseDueDate("2027-01-02"), checkout, now))?.code).toBe("VALIDATION_ERROR");
  });
});

describe("isFutureDateOnly", () => {
  it("treats today in PKT as not in the future", () => {
    expect(isFutureDateOnly(day("2026-01-15"), at("2026-01-14T19:00:00Z"))).toBe(false);
  });

  it("treats tomorrow in PKT as the future, even while UTC is still the old day", () => {
    expect(isFutureDateOnly(day("2026-01-15"), at("2026-01-14T18:59:59Z"))).toBe(true);
    expect(isFutureDateOnly(day("2026-01-16"), at("2026-01-14T19:00:00Z"))).toBe(true);
  });

  it("allows past dates", () => {
    expect(isFutureDateOnly(day("2020-05-01"), at("2026-01-14T10:00:00Z"))).toBe(false);
  });
});
