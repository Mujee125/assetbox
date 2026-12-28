import { z } from "zod";

export const MAX_EMAIL_LENGTH = 254;

/** Trim and lowercase. toLowerCase() (not toLocaleLowerCase) so the result never depends on the computer's language. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

// Trim and lowercase first, then check the length and the format.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(MAX_EMAIL_LENGTH, `Must be at most ${MAX_EMAIL_LENGTH} characters.`)
  .pipe(z.email("Must be a valid email address."));
