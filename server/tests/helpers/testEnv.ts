import { parseEnv } from "../../src/config/env";

export const TEST_CLIENT_URL = "http://localhost:5173";

// A valid set of settings for tests. It never reads the real .env file.
export function makeTestEnv(overrides: Record<string, string> = {}) {
  return parseEnv({
    NODE_ENV: "test",
    DATABASE_URL: "postgresql://user:pass@localhost:5434/assetbox_test",
    JWT_SECRET: "test-secret-test-secret-test-secret-123",
    CLIENT_URL: TEST_CLIENT_URL,
    ...overrides,
  });
}
