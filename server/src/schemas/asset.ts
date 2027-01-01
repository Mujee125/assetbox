import { z } from "zod";
import { parseDateOnly } from "../utils/dates";
import { idSchema, text } from "./common";

const PRICE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

// Optional text: a blank string becomes null. Only strings are accepted, so a number or an object is a 400.
function optionalText(max: number, options: { multiline?: boolean } = {}) {
  return text(max, { ...options, min: 0 })
    .transform((value) => (value === "" ? null : value))
    .nullable();
}

// Price stays a string from the request to the database. No Number math.
const priceField = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || PRICE_PATTERN.test(value),
    "Must be a number like 120 or 120.50 (up to 8 digits before the point, 2 after).",
  )
  .transform((value) => (value === "" ? null : value))
  .nullable();

// "YYYY-MM-DD" becomes a Date at UTC midnight. The "not in the future" rule needs the clock, so the service checks it.
const dateField = z
  .string()
  .trim()
  .refine((value) => value === "" || parseDateOnly(value) !== null, "Must be a real date like 2026-01-31.")
  .transform((value) => (value === "" ? null : parseDateOnly(value)))
  .nullable();

const conditionSchema = z.enum(["GOOD", "FAIR", "DAMAGED", "NEEDS_REPAIR"]);

// assetTag, status and isDeleted are never accepted from the client (strict object).
export const createAssetSchema = z
  .strictObject({
    name: text(200),
    categoryId: idSchema,
    serialNumber: optionalText(100).optional(),
    purchaseDate: dateField.optional(),
    purchasePrice: priceField.optional(),
    condition: conditionSchema.optional(),
    // Notes have no column on Asset. They are stored only in the first ConditionLog.
    notes: optionalText(500, { multiline: true }).optional(),
  })
  .refine(
    (data) =>
      !(data.condition === "DAMAGED" || data.condition === "NEEDS_REPAIR") ||
      (data.notes !== undefined && data.notes !== null),
    { path: ["notes"], error: "Notes are required when the condition is DAMAGED or NEEDS_REPAIR." },
  );

// Omitted = unchanged. null or blank clears an optional field. status, condition and assetTag are rejected (strict).
export const updateAssetSchema = z
  .strictObject({
    name: text(200).optional(),
    categoryId: idSchema.optional(),
    serialNumber: optionalText(100).optional(),
    purchaseDate: dateField.optional(),
    purchasePrice: priceField.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), "At least one field is required.");

export type CreateAssetInput = z.output<typeof createAssetSchema>;
export type UpdateAssetInput = z.output<typeof updateAssetSchema>;
