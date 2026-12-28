/**
 * Makes text safe to use inside a LIKE / ILIKE pattern. Without this, a user
 * who searches for "%" or "_" would match everything. PostgreSQL uses the
 * backslash as the default escape character, so we put one before \ % and _.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
