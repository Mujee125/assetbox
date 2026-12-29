import type { Role } from "@prisma/client";
import type { RequestHandler, Response } from "express";
import { prisma } from "../db/prisma";
import { AppError } from "../utils/appError";
import { isTokenStale, verifyToken } from "../utils/token";

// Exactly the fields CLAUDE.md allows. Nothing else is read.
export type AuthUser = {
  id: number;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: Date;
};

export type LoadUser = (id: number) => Promise<AuthUser | null>;

const loadUserFromDb: LoadUser = (id) =>
  prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, isActive: true, mustChangePassword: true, passwordChangedAt: true },
  });

// Header must be exactly "Bearer <token>": one space, no extra parts, capital B.
const BEARER = /^Bearer (\S+)$/;

// One message for every failure, so a caller cannot tell why the login was refused.
function unauthorized() {
  return new AppError("UNAUTHORIZED", "Authentication required.");
}

type Options = {
  secret: string;
  now?: () => Date;
  loadUser?: LoadUser;
};

/**
 * Reads the token, reloads the user on every request and stores it in res.locals.user.
 * A database error is NOT caught here: errorHandler turns connection errors into 503.
 */
export function createAuthenticate({
  secret,
  now = () => new Date(),
  loadUser = loadUserFromDb,
}: Options): RequestHandler {
  return async (req, res, next) => {
    const token = BEARER.exec(req.headers.authorization ?? "")?.[1];
    if (!token) throw unauthorized();

    const claims = verifyToken(token, secret, now());
    if (!claims) throw unauthorized();

    const user = await loadUser(claims.userId);
    if (!user || !user.isActive || isTokenStale(claims.iat, user.passwordChangedAt)) {
      throw unauthorized();
    }

    res.locals.user = user;
    next();
  };
}

/** Routes read the logged-in user here. Forgetting authenticate gives a 500, which tests will catch. */
export function getAuthUser(res: Response): AuthUser {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) throw new Error("Route is missing the authenticate middleware");
  return user;
}
