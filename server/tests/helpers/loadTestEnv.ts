import path from "node:path";
import dotenv from "dotenv";
import { assertSafeTestTarget } from "../../src/utils/safety";

// Loads server/.env.test over anything already set (override), so the dev
// DATABASE_URL can never be used by mistake. Then runs the safety guard.
// Returns the test database URL. Never prints it.
export function loadTestEnv(): string {
  const file = path.resolve(process.cwd(), ".env.test");
  const result = dotenv.config({ path: file, override: true, quiet: true });
  if (result.error) {
    throw new Error("Cannot read server/.env.test. Copy .env.test.example to .env.test and set the test database URL.");
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing in server/.env.test.");
  assertSafeTestTarget(url);
  return url;
}
