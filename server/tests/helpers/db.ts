import { prisma } from "../../src/db/prisma";
import { assertSafeTestTarget } from "../../src/utils/safety";

// Empties every table, children first (foreign-key order). Never TRUNCATE.
// Ids keep counting up after a reset, so tests must not rely on id = 1.
export async function resetDb(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("resetDb: DATABASE_URL is not set.");
  assertSafeTestTarget(url);

  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.conditionLog.deleteMany(),
    prisma.checkout.deleteMany(),
    prisma.asset.deleteMany(),
    prisma.category.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}
