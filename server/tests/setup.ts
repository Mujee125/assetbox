import { afterAll } from "vitest";
import { loadTestEnv } from "./helpers/loadTestEnv";

// Runs before every test file, inside the test worker.
// Loads .env.test and runs the guard again, so a test can never reach another database.
loadTestEnv();

// Close the database connection when a test file is finished.
// Imported only now, so the client is created after the guard passed.
// The .js ending is required for a dynamic import under Node16 rules.
afterAll(async () => {
  const { prisma } = await import("../src/db/prisma.js");
  await prisma.$disconnect();
});
