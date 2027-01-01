const MAX_ID = 2147483647;

// Same rule as the server (idParams): digits only, 1 to 2147483647, no "0", no "007", no "1e3".
// Returns null for anything else, so a bad URL never causes a request.
export function parseId(raw: string | undefined): number | null {
  if (raw === undefined || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  const value = Number(raw);
  return value <= MAX_ID ? value : null;
}
