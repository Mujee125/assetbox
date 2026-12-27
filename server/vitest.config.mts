import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Test files share one database, so they must run one after another.
    fileParallelism: false,
    hookTimeout: 30000,
  },
});
