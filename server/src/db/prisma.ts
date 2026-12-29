import { PrismaClient } from "@prisma/client";

// One shared client for the whole server.
// Query logging is never enabled: queries can contain personal data.
// log is empty so Prisma prints nothing itself; our own logger reports errors.
// "minimal" keeps error messages short (no code frames with values).
export const prisma = new PrismaClient({
  errorFormat: "minimal",
  log: [],
});
