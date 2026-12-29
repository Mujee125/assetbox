import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { AppError } from "../utils/appError";
import { checkNewPassword, hashPassword, verifyPassword } from "../utils/password";
import { signToken } from "../utils/token";

// The only user fields that ever leave the server from the auth routes.
const publicSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  mustChangePassword: true,
} as const;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicSelect }>;

// Built field by field, so a field added to the select later can never leak by accident.
function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

export type AuthServiceOptions = {
  secret: string;
  expiresIn: string;
  bcryptRounds: number;
  // Built once before the server listens. Same cost as real hashes.
  dummyHash: string;
};

export type ChangePasswordInput = { currentPassword: string; newPassword: string };

// One message for every login failure.
function invalidCredentials() {
  return new AppError("UNAUTHORIZED", "Invalid email or password.");
}

function fieldError(path: string, message: string) {
  return new AppError("VALIDATION_ERROR", "Invalid request.", [{ path, message }]);
}

export function createAuthService({ secret, expiresIn, bcryptRounds, dummyHash }: AuthServiceOptions) {
  /** The email must already be normalized (the schema does that). */
  async function login(email: string, password: string, now: Date = new Date()) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { ...publicSelect, passwordHash: true, isActive: true },
    });

    // bcrypt always runs, with the real hash or the dummy one, BEFORE isActive is looked at.
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? dummyHash);
    if (!user || !user.isActive || !passwordOk) throw invalidCredentials();

    const token = signToken({ userId: user.id, secret, expiresIn, now });
    return { token, user: toPublicUser(user) };
  }

  async function getMe(userId: number): Promise<PublicUser> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: publicSelect });
    if (!user) throw new AppError("UNAUTHORIZED", "Authentication required.");
    return toPublicUser(user);
  }

  async function changePassword(userId: number, input: ChangePasswordInput, now: Date = new Date()) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { ...publicSelect, passwordHash: true },
    });
    if (!user) throw new AppError("UNAUTHORIZED", "Authentication required.");

    // 400 on the field, never 401: the client logs the user out on every 401.
    if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw fieldError("currentPassword", "Current password is incorrect.");
    }
    if (input.newPassword === input.currentPassword) {
      throw fieldError("newPassword", "New password must be different from the current password.");
    }
    const problem = checkNewPassword(input.newPassword);
    if (problem) throw fieldError("newPassword", problem);

    const newHash = await hashPassword(input.newPassword, bcryptRounds);

    // Only succeeds if the hash is still the one we checked. Two simultaneous changes cannot both win.
    const { count } = await prisma.user.updateMany({
      where: { id: user.id, passwordHash: user.passwordHash },
      data: { passwordHash: newHash, mustChangePassword: false, passwordChangedAt: now },
    });
    if (count !== 1) {
      throw new AppError("CONFLICT", "Your password was just changed. Please try again.");
    }

    // Signed at the same "now" as passwordChangedAt, so the fresh token is accepted and every older one is not.
    const token = signToken({ userId: user.id, secret, expiresIn, now });
    return { token, user: { ...toPublicUser(user), mustChangePassword: false } };
  }

  return { login, getMe, changePassword };
}

export type AuthService = ReturnType<typeof createAuthService>;
