import { z } from "zod";
import type { AssetCondition, AssetDetail, CreateAssetPayload, UpdateAssetPayload } from "../lib/assetsApi";
import { todayPkt } from "../lib/dates";

// These rules mirror server/src/schemas/asset.ts. The server stays the authority:
// this file only gives the user a fast, clear message before a request is sent.
// Every form value is a string (HTML inputs give strings). Nothing is transformed here;
// the build functions at the bottom turn the values into the request body.

const SINGLE_LINE_FORBIDDEN = /\p{Cc}/u;
// Control characters except new line, carriage return and tab.
const MULTILINE_FORBIDDEN = /(?![\n\r\t])\p{Cc}/u;
const PRICE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_ID = 2147483647;
const NOT_ALLOWED = "Contains characters that are not allowed.";
const CONDITIONS_NEEDING_NOTES: readonly AssetCondition[] = ["DAMAGED", "NEEDS_REPAIR"];

function requiredText(max: number) {
  return z
    .string()
    .trim()
    .min(1, "Required.")
    .max(max, `Must be at most ${max} characters.`)
    .refine((value) => !SINGLE_LINE_FORBIDDEN.test(value), NOT_ALLOWED);
}

// Blank is allowed (it means "no value").
function optionalText(max: number, multiline = false) {
  const forbidden = multiline ? MULTILINE_FORBIDDEN : SINGLE_LINE_FORBIDDEN;
  return z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters.`)
    .refine((value) => !forbidden.test(value), NOT_ALLOWED);
}

// "2026-02-31" is rejected; so is a year below 100 (Date.UTC would map it to 19xx).
function isRealDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const categoryId = z
  .string()
  .refine((value) => /^[1-9]\d{0,9}$/.test(value) && Number(value) <= MAX_ID, "Choose a category.");

const purchasePrice = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || PRICE_PATTERN.test(value),
    "Must be a number like 120 or 120.50 (up to 8 digits before the point, 2 after).",
  );

// Plain calendar dates "YYYY-MM-DD" compare correctly as text.
const purchaseDate = z
  .string()
  .trim()
  .refine((value) => value === "" || isRealDate(value), "Must be a real date like 2026-01-31.")
  .refine((value) => value === "" || !isRealDate(value) || value <= todayPkt(), "Cannot be in the future.");

const assetFields = {
  name: requiredText(200),
  categoryId,
  serialNumber: optionalText(100),
  purchaseDate,
  purchasePrice,
};

// Edit: no condition and no notes, because PUT /assets/:id rejects them.
export const assetEditSchema = z.object(assetFields);

export const assetCreateSchema = z
  .object({
    ...assetFields,
    condition: z.enum(["GOOD", "FAIR", "DAMAGED", "NEEDS_REPAIR"]),
    notes: optionalText(500, true),
  })
  .refine((values) => !CONDITIONS_NEEDING_NOTES.includes(values.condition) || values.notes !== "", {
    path: ["notes"],
    error: "Notes are required when the condition is Damaged or Needs repair.",
  });

export type AssetEditValues = z.infer<typeof assetEditSchema>;
export type AssetCreateValues = z.infer<typeof assetCreateSchema>;

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function buildCreatePayload(values: AssetCreateValues): CreateAssetPayload {
  return {
    name: values.name.trim(),
    categoryId: Number(values.categoryId),
    serialNumber: blankToNull(values.serialNumber),
    purchaseDate: blankToNull(values.purchaseDate),
    purchasePrice: blankToNull(values.purchasePrice),
    condition: values.condition,
    notes: blankToNull(values.notes),
  };
}

// The edit form starts from what the server sent (null and missing become "").
export function assetToEditValues(asset: AssetDetail): AssetEditValues {
  return {
    name: asset.name,
    categoryId: String(asset.category.id),
    serialNumber: asset.serialNumber ?? "",
    purchaseDate: asset.purchaseDate ?? "",
    purchasePrice: asset.purchasePrice ?? "",
  };
}

// "1500" and "1500.00" and "01500.0" are the same price. Text work only, no Number math.
function normalizePrice(value: string): string {
  const trimmed = value.trim();
  if (!PRICE_PATTERN.test(trimmed)) return trimmed;
  const [whole = "", fraction = ""] = trimmed.split(".");
  return `${whole.replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

// Only the fields the user changed. null means nothing changed, so no request is needed.
// "initial" is what the user saw when the form opened.
export function buildUpdatePayload(initial: AssetEditValues, current: AssetEditValues): UpdateAssetPayload | null {
  const payload: UpdateAssetPayload = {};

  const name = current.name.trim();
  if (name !== initial.name.trim()) payload.name = name;

  const category = current.categoryId.trim();
  if (category !== initial.categoryId.trim()) payload.categoryId = Number(category);

  const serial = current.serialNumber.trim();
  if (serial !== initial.serialNumber.trim()) payload.serialNumber = blankToNull(serial);

  const date = current.purchaseDate.trim();
  if (date !== initial.purchaseDate.trim()) payload.purchaseDate = blankToNull(date);

  if (normalizePrice(current.purchasePrice) !== normalizePrice(initial.purchasePrice)) {
    payload.purchasePrice = blankToNull(current.purchasePrice);
  }

  return Object.keys(payload).length === 0 ? null : payload;
}
