import { z } from "zod";
import { MAX_ID, paginationShape, positiveIntString, text } from "./common";

// Query string of GET /assets. strictObject: an unknown key is a 400.
// A repeated key (?status=A&status=B) arrives as an array, which z.string() and z.enum() reject.
// An empty status or categoryId is a 400 too; only an empty q means "no search".
export const listAssetsQuerySchema = z.strictObject({
  ...paginationShape,
  // Trimmed, at most 100 characters, no control characters. Blank = no search (the service checks).
  q: text(100, { min: 0 }).optional(),
  status: z.enum(["AVAILABLE", "CHECKED_OUT", "UNDER_REPAIR", "RETIRED"]).optional(),
  condition: z.enum(["GOOD", "FAIR", "DAMAGED", "NEEDS_REPAIR"]).optional(),
  categoryId: positiveIntString(MAX_ID).optional(),
});

export type ListAssetsQuery = z.output<typeof listAssetsQuerySchema>;
