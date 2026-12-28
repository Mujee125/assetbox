import { AppError } from "./appError";

// Business time is PKT = UTC+5, with no daylight saving. We store UTC, so we
// do the +5 hours math by hand. We never use the computer's own timezone,
// so the results are the same on every machine (your PC, Render, tests).
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PKT_OFFSET_MS = 5 * HOUR_MS;

export const MAX_DUE_DAYS = 365;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Strict "YYYY-MM-DD" to a Date at UTC midnight. Returns null for anything else (like 2026-02-31). */
export function parseDateOnly(value: string): Date | null {
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  // JavaScript moves impossible dates forward (Feb 31 becomes Mar 3). Reject those.
  const same = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return same ? date : null;
}

/** A Date to "YYYY-MM-DD", read with UTC getters. */
export function formatDateOnly(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Today's date in PKT as "YYYY-MM-DD". Never use toISOString() for this: it gives the UTC date. */
export function todayPKT(now: Date): string {
  return formatDateOnly(new Date(now.getTime() + PKT_OFFSET_MS));
}

/** The moment (as a UTC Date) when the PKT day containing `now` began, at 00:00 PKT. */
export function startOfPktDay(now: Date): Date {
  const pktTime = now.getTime() + PKT_OFFSET_MS;
  return new Date(Math.floor(pktTime / DAY_MS) * DAY_MS - PKT_OFFSET_MS);
}

/** 23:59:59 PKT on the given date-only value (a Date at UTC midnight from parseDateOnly). */
export function endOfDayPKT(dateOnly: Date): Date {
  return new Date(dateOnly.getTime() - PKT_OFFSET_MS + DAY_MS - 1000);
}

/** Whole PKT calendar days from `from` to `to`. One second across midnight counts as 1. Negative if `to` is earlier. */
export function pktDayDiff(from: Date, to: Date): number {
  return Math.round((startOfPktDay(to).getTime() - startOfPktDay(from).getTime()) / DAY_MS);
}

function dueDateError(message: string): AppError {
  return new AppError("VALIDATION_ERROR", "Invalid request.", [{ path: "dueDate", message }]);
}

/** "YYYY-MM-DD" from the client to the due moment, 23:59:59 PKT. Throws a 400 for anything else. */
export function parseDueDate(value: string): Date {
  const parsed = parseDateOnly(value);
  if (!parsed) throw dueDateError("Must be a real date written as YYYY-MM-DD.");
  return endOfDayPKT(parsed);
}

/** The due date must be today (PKT) or later, and at most 365 PKT days after the checkout date. */
export function assertDueDateInRange(dueDate: Date, checkoutDate: Date, now: Date): void {
  if (pktDayDiff(now, dueDate) < 0) {
    throw dueDateError("Cannot be in the past.");
  }
  if (pktDayDiff(checkoutDate, dueDate) > MAX_DUE_DAYS) {
    throw dueDateError(`Can be at most ${MAX_DUE_DAYS} days after checkout.`);
  }
}

/** True when a date-only value (like purchaseDate) is after today in PKT. */
export function isFutureDateOnly(date: Date, now: Date): boolean {
  // Both sides are "YYYY-MM-DD" with 4-digit years, so comparing the text is correct.
  return formatDateOnly(date) > todayPKT(now);
}
