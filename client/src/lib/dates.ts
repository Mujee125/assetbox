// One date format for the whole app.
// Date-only values (purchase date) are plain calendar dates: format them with timeZone "UTC"
// so the user's own time zone can never move the day.
// "Today" for the business is the PKT calendar day. Never use toISOString() for it:
// it is always UTC and gives the wrong day between 00:00 and 05:00 PKT.
const BUSINESS_TIME_ZONE = "Asia/Karachi";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function partsOf(date: Date, timeZone: string): { year: string; month: string; day: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

// "2026-01-02" -> "02 Jan 2026". A value that is not a real calendar date is returned unchanged.
export function formatDateOnly(value: string): string {
  const match = DATE_ONLY.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  // Rejects dates like 2026-02-31 that the Date constructor would roll over.
  if (Number.isNaN(date.getTime())) return value;
  const { year, month, day } = partsOf(date, "UTC");
  if (`${year}-${month}-${day}` !== value) return value;
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

// The current calendar day in PKT as "YYYY-MM-DD" (for the max of a date input).
export function todayPkt(now: Date = new Date()): string {
  const { year, month, day } = partsOf(now, BUSINESS_TIME_ZONE);
  return `${year}-${month}-${day}`;
}
