import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTERS,
  LIST_PAGE_SIZE,
  buildListParams,
  cleanSearch,
  hasActiveFilters,
  pageCount,
  type AssetFilters,
} from "./assetListParams";

function filters(change: Partial<AssetFilters>): AssetFilters {
  return { ...EMPTY_FILTERS, ...change };
}

describe("cleanSearch", () => {
  it("trims the text", () => {
    expect(cleanSearch("  dell  ")).toBe("dell");
  });

  it("turns a whitespace-only text into an empty string", () => {
    expect(cleanSearch("   ")).toBe("");
    expect(cleanSearch("\t\n")).toBe("");
  });

  it("turns a control character into a space, so the server does not answer 400", () => {
    expect(cleanSearch("a\tb")).toBe("a b");
    expect(cleanSearch("bad\u0007text")).toBe("bad text");
    expect(cleanSearch("end\u0007")).toBe("end");
  });

  it("keeps inner spaces and the characters % _ and backslash", () => {
    expect(cleanSearch("dell  3620")).toBe("dell  3620");
    expect(cleanSearch("100%_done\\x")).toBe("100%_done\\x");
  });
});

describe("buildListParams", () => {
  it("sends only page and pageSize when nothing is set", () => {
    const params = buildListParams(EMPTY_FILTERS, 1);
    expect(params).toEqual({ page: 1, pageSize: LIST_PAGE_SIZE });
    expect(Object.keys(params).sort()).toEqual(["page", "pageSize"]);
  });

  it("passes the page through", () => {
    expect(buildListParams(EMPTY_FILTERS, 7).page).toBe(7);
  });

  it("sends a trimmed q and leaves out a whitespace-only q", () => {
    expect(buildListParams(filters({ q: "  dell " }), 1).q).toBe("dell");
    expect(Object.keys(buildListParams(filters({ q: "   " }), 1))).not.toContain("q");
  });

  it("sends status and condition when chosen", () => {
    const params = buildListParams(filters({ status: "RETIRED", condition: "FAIR" }), 1);
    expect(params.status).toBe("RETIRED");
    expect(params.condition).toBe("FAIR");
  });

  it("sends categoryId as a number", () => {
    expect(buildListParams(filters({ categoryId: "13" }), 1).categoryId).toBe(13);
  });

  it.each(["", "0", "abc", "007", "1e3", "-1", "1.5", "2147483648", " 13"])(
    "leaves out the categoryId %j",
    (categoryId) => {
      expect(Object.keys(buildListParams(filters({ categoryId }), 1))).not.toContain("categoryId");
    },
  );

  it("combines every filter", () => {
    const params = buildListParams(
      { q: "dell", status: "AVAILABLE", condition: "GOOD", categoryId: "2" },
      3,
    );
    expect(params).toEqual({
      q: "dell",
      status: "AVAILABLE",
      condition: "GOOD",
      categoryId: 2,
      page: 3,
      pageSize: LIST_PAGE_SIZE,
    });
  });
});

describe("hasActiveFilters", () => {
  it("is false when nothing narrows the list", () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters(filters({ q: "   " }))).toBe(false);
    expect(hasActiveFilters(filters({ categoryId: "abc" }))).toBe(false);
  });

  it("is true for each single filter", () => {
    expect(hasActiveFilters(filters({ q: "dell" }))).toBe(true);
    expect(hasActiveFilters(filters({ status: "AVAILABLE" }))).toBe(true);
    expect(hasActiveFilters(filters({ condition: "GOOD" }))).toBe(true);
    expect(hasActiveFilters(filters({ categoryId: "5" }))).toBe(true);
  });
});

describe("pageCount", () => {
  it.each([
    [0, 10, 1],
    [1, 10, 1],
    [10, 10, 1],
    [11, 10, 2],
    [100, 10, 10],
    [101, 10, 11],
    [5, 0, 1],
    [-3, 10, 1],
  ])("total %i with pageSize %i is %i page(s)", (total, pageSize, expected) => {
    expect(pageCount(total, pageSize)).toBe(expected);
  });
});

