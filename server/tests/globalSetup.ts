import { spawnSync } from "node:child_process";
import { loadTestEnv } from "./helpers/loadTestEnv";

// Runs once before all test files.
// 1) load .env.test and run the guard (if it fails, nothing else runs)
// 2) bring the test database up to date with the committed migrations
export default function setup(): void {
  const url = loadTestEnv();

  // One command string with shell: true, so it also works on Windows.
  const result = spawnSync("npx --no-install prisma migrate deploy", {
    shell: true,
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
    timeout: 120000,
  });

  if (result.status !== 0) {
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.slice(-2000);
    throw new Error(`prisma migrate deploy failed on the test database (exit ${String(result.status)}).\n${output}`);
  }
}
