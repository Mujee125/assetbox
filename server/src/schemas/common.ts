import { z } from "zod";

// Postgres "Int" columns stop at this number. Bigger ids would cause a database error.
export const MAX_ID = 2147483647;
// Pagination limits from CLAUDE.md: page 1-10000, pageSize 1-50 (default 10).
export const MAX_PAGE = 10000;
export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 10;

/**
 * Text field helper. It trims the value, checks the length, and rejects
 * control characters (a NUL character "\u0000" would make Postgres fail with a 500).
 * multiline: true still allows new lines and tabs.
 */
export function text(max: number, options: { min?: number; multiline?: boolean } = {}) {
  const { min = 1, multiline = false } = options;
  return z
    .string()
    .trim()
    .min(min, min === 1 ? "Required." : `Must be at least ${min} characters.`)
    .max(max, `Must be at most ${max} characters.`)
    .refine((value) => !hasBadControlChars(value, multiline), "Contains characters that are not allowed.");
}

function hasBadControlChars(value: string, multiline: boolean): boolean {
  const toCheck = multiline ? value.replace(/[\n\r\t]/g, "") : value;
  return /\p{Cc}/u.test(toCheck);
}

// An id sent inside a JSON body (a real number).
export const idSchema = z.number().int().min(1).max(MAX_ID);

// A whole number written as text, like in a URL. No "0", no "-1", no "007", no "1e3".
export function positiveIntString(max: number) {
  return z
    .string()
    .regex(/^[1-9]\d{0,9}$/, "Must be a positive whole number.")
    .transform(Number)
    .pipe(z.number().max(max, `Must be at most ${max}.`));
}

// For routes like /assets/:id. Strict: an unexpected URL parameter is a 400.
export const idParams = z.strictObject({ id: positiveIntString(MAX_ID) });

// List routes build their query schema like this, so unknown keys stay a 400:
//   z.strictObject({ ...paginationShape, status: ... })
export const paginationShape = {
  page: positiveIntString(MAX_PAGE).default(1),
  pageSize: positiveIntString(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
};

export const paginationSchema = z.strictObject(paginationShape);

export type Pagination = z.infer<typeof paginationSchema>;

export function toSkipTake({ page, pageSize }: Pagination) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
