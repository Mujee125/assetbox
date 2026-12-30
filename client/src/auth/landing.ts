import { isSafeReturnPath } from "../lib/returnPath";
import type { Role } from "./authContext";

// Admin lands on the dashboard, employee on "my checkouts".
export function landingPath(role: Role): string {
  return role === "ADMIN" ? "/dashboard" : "/my-checkouts";
}

// Reads the "from" path that ProtectedRoute puts in the router state.
// Returns null unless it passes isSafeReturnPath (and is not /logout).
export function readReturnPath(state: unknown): string | null {
  if (typeof state !== "object" || state === null) return null;
  const from = (state as { from?: unknown }).from;
  if (!isSafeReturnPath(from)) return null;
  if (from === "/logout" || from.startsWith("/logout?")) return null;
  return from;
}
