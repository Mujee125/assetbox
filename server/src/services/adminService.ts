import { Prisma, Role } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { emailSchema } from "../schemas/email";
import { checkNewPassword, hashPassword } from "../utils/password";

// The name rule is not written in the docs. The column is VarChar(100),
// so: trimmed, 1 to 100 characters (same as category names).
const nameSchema = z.string().trim().min(1, "Name is required.").max(100, "Name must be 100 characters or fewer.");

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export function parseAdminName(raw: string): Parsed<string> {
  const result = nameSchema.safeParse(raw);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, message: result.error.issues[0]?.message ?? "Name is not valid." };
}

/** Same email rule as the login and the API: trimmed, lowercase, max 254, valid address. */
export function parseAdminEmail(raw: string): Parsed<string> {
  const result = emailSchema.safeParse(raw);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, message: result.error.issues[0]?.message ?? "Email is not valid." };
}

export type CreateAdminInput = { name: string; email: string; password: string; bcryptRounds: number };

export type CreateAdminResult =
  | { ok: true; user: { id: number; name: string; email: string } }
  | { ok: false; field: "name" | "email" | "password"; message: string };

/**
 * Creates one ADMIN who must change the password at the first login.
 * Never returns or logs the password or the hash.
 * A taken email is refused; the existing user is never changed.
 */
export async function createAdminUser(prisma: PrismaClient, input: CreateAdminInput): Promise<CreateAdminResult> {
  const name = parseAdminName(input.name);
  if (!name.ok) return { ok: false, field: "name", message: name.message };
  const email = parseAdminEmail(input.email);
  if (!email.ok) return { ok: false, field: "email", message: email.message };
  // The password is not trimmed: spaces are part of it.
  const passwordProblem = checkNewPassword(input.password);
  if (passwordProblem) return { ok: false, field: "password", message: passwordProblem };

  const passwordHash = await hashPassword(input.password, input.bcryptRounds);
  try {
    const user = await prisma.user.create({
      data: {
        name: name.value,
        email: email.value,
        passwordHash,
        role: Role.ADMIN,
        mustChangePassword: true,
        // Node's clock, like the tokens, not the database default.
        passwordChangedAt: new Date(),
      },
      select: { id: true, name: true, email: true },
    });
    return { ok: true, user };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, field: "email", message: "A user with this email already exists." };
    }
    throw error;
  }
}
