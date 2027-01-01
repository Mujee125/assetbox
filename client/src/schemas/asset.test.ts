import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssetDetail } from "../lib/assetsApi";
import {
  assetCreateSchema,
  assetEditSchema,
  assetToEditValues,
  buildCreatePayload,
  buildUpdatePayload,
  type AssetCreateValues,
  type AssetEditValues,
} from "./asset";

const base: AssetCreateValues = {
  name: "Laptop",
  categoryId: "3",
  serialNumber: "",
  purchaseDate: "",
  purchasePrice: "",
  condition: "GOOD",
  notes: "",
};

type Issue = { path: readonly PropertyKey[]; message: string };

function firstMessages(issues: readonly Issue[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (!(key in result)) result[key] = issue.message;
  }
  return result;
}

function createErrors(values: AssetCreateValues): Record<string, string> {
  const result = assetCreateSchema.safeParse(values);
  return result.success ? {} : firstMessages(result.error.issues);
}

function editErrors(values: AssetEditValues): Record<string, string> {
  const result = assetEditSchema.safeParse(values);
  return result.success ? {} : firstMessages(result.error.issues);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("assetCreateSchema: name", () => {
  it("accepts a normal name and trims it", () => {
    expect(createErrors(base)).toEqual({});
    expect(assetCreateSchema.parse({ ...base, name: "  Laptop  " }).name).toBe("Laptop");
  });

  it("requires a name (blank and whitespace-only)", () => {
    expect(createErrors({ ...base, name: "" }).name).toBe("Required.");
    expect(createErrors({ ...base, name: "   " }).name).toBe("Required.");
  });

  it("allows 200 characters and rejects 201", () => {
    expect(createErrors({ ...base, name: "x".repeat(200) })).toEqual({});
    expect(createErrors({ ...base, name: "x".repeat(201) }).name).toBe("Must be at most 200 characters.");
  });

  it("rejects control characters (tab, new line, NUL)", () => {
    expect(createErrors({ ...base, name: "a\tb" }).name).toBeDefined();
    expect(createErrors({ ...base, name: "a\nb" }).name).toBeDefined();
    expect(createErrors({ ...base, name: "a\u0000b" }).name).toBeDefined();
  });
});

describe("assetCreateSchema: category", () => {
  it.each(["1", "3", "2147483647"])("accepts %j", (value) => {
    expect(createErrors({ ...base, categoryId: value })).toEqual({});
  });

  it.each(["", "abc", "0", "-1", "1.5", "03", " 3", "2147483648", "99999999999"])("rejects %j", (value) => {
    expect(createErrors({ ...base, categoryId: value }).categoryId).toBe("Choose a category.");
  });
});

describe("assetCreateSchema: serial number and notes", () => {
  it("accepts blank and 100 characters, rejects 101", () => {
    expect(createErrors({ ...base, serialNumber: "" })).toEqual({});
    expect(createErrors({ ...base, serialNumber: "s".repeat(100) })).toEqual({});
    expect(createErrors({ ...base, serialNumber: "s".repeat(101) }).serialNumber).toBeDefined();
  });

  it("rejects control characters in the serial number, even a tab", () => {
    expect(createErrors({ ...base, serialNumber: "a\tb" }).serialNumber).toBeDefined();
    expect(createErrors({ ...base, serialNumber: "a\u0000b" }).serialNumber).toBeDefined();
  });

  it("allows new lines and tabs in notes but not NUL, 500 characters at most", () => {
    expect(createErrors({ ...base, notes: "line one\nline two\tend" })).toEqual({});
    expect(createErrors({ ...base, notes: "a\u0000b" }).notes).toBeDefined();
    expect(createErrors({ ...base, notes: "n".repeat(500) })).toEqual({});
    expect(createErrors({ ...base, notes: "n".repeat(501) }).notes).toBeDefined();
  });
});

describe("assetCreateSchema: purchase price", () => {
  it.each(["", "0", "0.5", "0.05", "120", "120.50", "99999999.99", "007", "  12.5  ", "   "])(
    "accepts %j",
    (price) => {
      expect(createErrors({ ...base, purchasePrice: price })).toEqual({});
    },
  );

  it.each(["100000000", "1.234", "-1", "1,5", "1e3", "abc", ".5", "5.", "+5", "1 2", "100000000.00"])(
    "rejects %j",
    (price) => {
      expect(createErrors({ ...base, purchasePrice: price }).purchasePrice).toMatch(/^Must be a number/);
    },
  );
});

describe("assetCreateSchema: purchase date", () => {
  it("accepts blank and a real past date", () => {
    expect(createErrors({ ...base, purchaseDate: "" })).toEqual({});
    expect(createErrors({ ...base, purchaseDate: "2000-01-01" })).toEqual({});
    expect(createErrors({ ...base, purchaseDate: "2024-02-29" })).toEqual({});
  });

  it.each(["2026-02-31", "2026-13-01", "2026-00-10", "2026-1-2", "02/01/2026", "abc", "0000-01-01"])(
    "rejects %j as not a real date",
    (date) => {
      expect(createErrors({ ...base, purchaseDate: date }).purchaseDate).toBe("Must be a real date like 2026-01-31.");
    },
  );

  it("rejects a date far in the future", () => {
    expect(createErrors({ ...base, purchaseDate: "2999-01-01" }).purchaseDate).toBe("Cannot be in the future.");
  });

  it("uses the PKT day: today is allowed, tomorrow is not, and it flips at PKT midnight", () => {
    vi.useFakeTimers();
    // 18:59:59 UTC = 23:59:59 PKT on 1 Jan 2026
    vi.setSystemTime(new Date("2026-01-01T18:59:59.000Z"));
    expect(createErrors({ ...base, purchaseDate: "2026-01-01" })).toEqual({});
    expect(createErrors({ ...base, purchaseDate: "2026-01-02" }).purchaseDate).toBe("Cannot be in the future.");
    // 19:00:00 UTC = 00:00:00 PKT on 2 Jan 2026
    vi.setSystemTime(new Date("2026-01-01T19:00:00.000Z"));
    expect(createErrors({ ...base, purchaseDate: "2026-01-02" })).toEqual({});
    expect(createErrors({ ...base, purchaseDate: "2026-01-03" }).purchaseDate).toBe("Cannot be in the future.");
  });
});

describe("assetCreateSchema: condition and notes", () => {
  it("accepts Good and Fair without notes", () => {
    expect(createErrors({ ...base, condition: "GOOD", notes: "" })).toEqual({});
    expect(createErrors({ ...base, condition: "FAIR", notes: "" })).toEqual({});
  });

  it("requires notes for Damaged and Needs repair (blank and whitespace-only)", () => {
    for (const condition of ["DAMAGED", "NEEDS_REPAIR"] as const) {
      expect(createErrors({ ...base, condition, notes: "" }).notes).toMatch(/^Notes are required/);
      expect(createErrors({ ...base, condition, notes: "   " }).notes).toMatch(/^Notes are required/);
      expect(createErrors({ ...base, condition, notes: "Cracked screen" })).toEqual({});
    }
  });

  it("rejects an unknown condition", () => {
    expect(createErrors({ ...base, condition: "BROKEN" as never }).condition).toBeDefined();
  });
});

describe("assetEditSchema", () => {
  const edit: AssetEditValues = {
    name: "Laptop",
    categoryId: "3",
    serialNumber: "",
    purchaseDate: "",
    purchasePrice: "",
  };

  it("has exactly the five editable fields (no condition, no notes)", () => {
    expect(Object.keys(assetEditSchema.shape).sort()).toEqual(
      ["categoryId", "name", "purchaseDate", "purchasePrice", "serialNumber"],
    );
  });

  it("applies the same field rules", () => {
    expect(editErrors(edit)).toEqual({});
    expect(editErrors({ ...edit, name: " " }).name).toBe("Required.");
    expect(editErrors({ ...edit, purchasePrice: "1.234" }).purchasePrice).toBeDefined();
    expect(editErrors({ ...edit, purchaseDate: "2999-01-01" }).purchaseDate).toBe("Cannot be in the future.");
    expect(editErrors({ ...edit, categoryId: "" }).categoryId).toBe("Choose a category.");
  });
});

describe("buildCreatePayload", () => {
  it("sends null for blank optional fields and a number for the category", () => {
    expect(buildCreatePayload(base)).toEqual({
      name: "Laptop",
      categoryId: 3,
      serialNumber: null,
      purchaseDate: null,
      purchasePrice: null,
      condition: "GOOD",
      notes: null,
    });
  });

  it("keeps filled fields and trims them", () => {
    const payload = buildCreatePayload({
      name: " Laptop ",
      categoryId: "12",
      serialNumber: " SN-1 ",
      purchaseDate: "2025-05-06",
      purchasePrice: "1500.50",
      condition: "DAMAGED",
      notes: " Cracked screen ",
    });
    expect(payload).toEqual({
      name: "Laptop",
      categoryId: 12,
      serialNumber: "SN-1",
      purchaseDate: "2025-05-06",
      purchasePrice: "1500.50",
      condition: "DAMAGED",
      notes: "Cracked screen",
    });
  });
});

describe("assetToEditValues", () => {
  const admin: AssetDetail = {
    id: 1,
    assetTag: "AB-0001",
    name: "Laptop",
    status: "AVAILABLE",
    condition: "GOOD",
    category: { id: 7, name: "Laptops" },
    serialNumber: "SN-1",
    purchaseDate: "2025-05-06",
    purchasePrice: "1500.00",
  };

  it("turns the server asset into form strings", () => {
    expect(assetToEditValues(admin)).toEqual({
      name: "Laptop",
      categoryId: "7",
      serialNumber: "SN-1",
      purchaseDate: "2025-05-06",
      purchasePrice: "1500.00",
    });
  });

  it("turns null and missing optional fields into blank strings", () => {
    expect(assetToEditValues({ ...admin, serialNumber: null, purchaseDate: null, purchasePrice: null })).toMatchObject({
      serialNumber: "",
      purchaseDate: "",
      purchasePrice: "",
    });
    const reduced: AssetDetail = { id: 1, assetTag: "AB-0001", name: "Laptop", status: "AVAILABLE", condition: "GOOD", category: { id: 7, name: "Laptops" } };
    expect(assetToEditValues(reduced)).toMatchObject({ serialNumber: "", purchaseDate: "", purchasePrice: "" });
  });
});

describe("buildUpdatePayload", () => {
  const initial: AssetEditValues = {
    name: "Laptop",
    categoryId: "3",
    serialNumber: "SN-1",
    purchaseDate: "2025-05-06",
    purchasePrice: "1500.00",
  };

  it("returns null when nothing changed", () => {
    expect(buildUpdatePayload(initial, { ...initial })).toBeNull();
  });

  it("returns null when only surrounding whitespace changed", () => {
    expect(buildUpdatePayload(initial, { ...initial, name: " Laptop ", serialNumber: "SN-1 " })).toBeNull();
  });

  it("sends only the changed field", () => {
    expect(buildUpdatePayload(initial, { ...initial, name: "Laptop Pro" })).toEqual({ name: "Laptop Pro" });
    expect(buildUpdatePayload(initial, { ...initial, categoryId: "5" })).toEqual({ categoryId: 5 });
    expect(buildUpdatePayload(initial, { ...initial, purchaseDate: "2025-06-01" })).toEqual({
      purchaseDate: "2025-06-01",
    });
  });

  it("sends null when an optional field is cleared", () => {
    expect(buildUpdatePayload(initial, { ...initial, serialNumber: "" })).toEqual({ serialNumber: null });
    expect(buildUpdatePayload(initial, { ...initial, purchaseDate: "" })).toEqual({ purchaseDate: null });
    expect(buildUpdatePayload(initial, { ...initial, purchasePrice: "  " })).toEqual({ purchasePrice: null });
  });

  it("sends a value when an empty optional field is filled", () => {
    const empty: AssetEditValues = { ...initial, serialNumber: "", purchaseDate: "", purchasePrice: "" };
    expect(buildUpdatePayload(empty, { ...empty, serialNumber: "SN-9" })).toEqual({ serialNumber: "SN-9" });
    expect(buildUpdatePayload(empty, { ...empty, purchasePrice: "0" })).toEqual({ purchasePrice: "0" });
  });

  it("treats a change of letter case as a change (the server decides about duplicates)", () => {
    expect(buildUpdatePayload(initial, { ...initial, serialNumber: "sn-1" })).toEqual({ serialNumber: "sn-1" });
  });

  it("compares prices as values, not as text", () => {
    expect(buildUpdatePayload(initial, { ...initial, purchasePrice: "1500" })).toBeNull();
    expect(buildUpdatePayload(initial, { ...initial, purchasePrice: "1500.0" })).toBeNull();
    expect(buildUpdatePayload(initial, { ...initial, purchasePrice: "01500.00" })).toBeNull();
    expect(buildUpdatePayload({ ...initial, purchasePrice: "7.00" }, { ...initial, purchasePrice: "007" })).toBeNull();
    expect(buildUpdatePayload(initial, { ...initial, purchasePrice: "1500.5" })).toEqual({ purchasePrice: "1500.5" });
    expect(buildUpdatePayload({ ...initial, purchasePrice: "0.00" }, { ...initial, purchasePrice: "0" })).toBeNull();
  });

  it("sends several changed fields together", () => {
    expect(
      buildUpdatePayload(initial, { ...initial, name: "New", serialNumber: "", purchasePrice: "20" }),
    ).toEqual({ name: "New", serialNumber: null, purchasePrice: "20" });
  });
});
