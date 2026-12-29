import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Test files share one database, so they must run one after another.
    fileParallelism: false,
    hookTimeout: 30000,
    // Once: guard, then migrate the test database.
    globalSetup: ["./tests/globalSetup.ts"],
    // Before every test file: load .env.test, guard again, disconnect at the end.
    setupFiles: ["./tests/setup.ts"],
  },
});
