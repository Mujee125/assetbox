// Dev seed: two accounts and five categories. Safe to run many times.
// Local database only. Never run this against a hosted database.
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { Role } from "@prisma/client";
import { assertSafeSeedTarget } from "../src/utils/safety.js";

// Fake passwords for local development only (8 to 72 bytes).
// They live only in this file. Real admins are made with create-admin.
const DEV_USERS = [
  { name: "Dev Admin", email: "admin@assetbox.local", password: "DevAdmin!2026", role: Role.ADMIN },
  { name: "Dev Employee", email: "employee@assetbox.local", password: "DevEmployee!2026", role: Role.EMPLOYEE },
];

const CATEGORIES = ["Laptops", "Monitors", "Phones", "Peripherals", "Furniture"];

const BCRYPT_ROUNDS = 12;

function say(message: string): void {
  process.stdout.write(`${message}\n`);
}

async function main(): Promise<void> {
  dotenv.config({ quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");

  // The guard runs before the database client exists.
  assertSafeSeedTarget(url, { allowRemote: false });

  // Imported only now, so the client is created after the guard passed.
  const { prisma } = await import("../src/db/prisma.js");

  try {
    for (const dev of DEV_USERS) {
      const passwordHash = await bcrypt.hash(dev.password, BCRYPT_ROUNDS);
      // update is empty on purpose: a re-run never resets a changed password.
      await prisma.user.upsert({
        where: { email: dev.email },
        update: {},
        create: {
          name: dev.name,
          email: dev.email,
          passwordHash,
          role: dev.role,
          mustChangePassword: false,
        },
      });
    }

    // Category names are unique through a raw lower(name) index, so upsert
    // is not possible. Look for the name (any case), create it if missing.
    for (const name of CATEGORIES) {
      const existing = await prisma.category.findFirst({
        where: { name: { equals: name, mode: "insensitive" } },
        select: { id: true },
      });
      if (!existing) await prisma.category.create({ data: { name } });
    }

    const [users, categories] = await Promise.all([prisma.user.count(), prisma.category.count()]);
    say(`Seed done. Users in database: ${users}. Categories in database: ${categories}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Print the error name and message only. Never print the database URL.
  const text = error instanceof Error ? `${error.name}: ${error.message}` : "unknown error";
  process.stderr.write(`Seed failed. ${text}\n`);
  process.exit(1);
});
