import type { Role } from "@prisma/client";
import express, { Router } from "express";
import type { RequestHandler } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db/prisma";
import { createAuthenticate } from "../src/middleware/authenticate";
import { errorHandler } from "../src/middleware/errorHandler";
import { requestId } from "../src/middleware/requestId";
import { requirePasswordChanged } from "../src/middleware/requirePasswordChanged";
import { requireRole } from "../src/middleware/requireRole";
import { signToken } from "../src/utils/token";
import { resetDb } from "./helpers/db";
import { testAppOptions } from "./helpers/testApp";
import { makeTestEnv } from "./helpers/testEnv";

const env = makeTestEnv();
const ROLES: Role[] = ["ADMIN", "EMPLOYEE"];

type Row = {
  name: string;
  method: "get" | "post" | "put" | "delete";
  path: string;
  // "public": no login needed. Otherwise the roles that may call the route.
  access: "public" | Role[];
  // Protected rows only: may a user who must change the password call it?
  mustChange?: boolean;
};

// One row per route. Every later story adds its routes here.
// The test sends no valid body, so an allowed call may answer 400 or 200.
// What matters is that it is not stopped with 401 or 403.
const ROWS: Row[] = [
  { name: "GET /api/health", method: "get", path: "/api/health", access: "public" },
  { name: "POST /api/auth/login", method: "post", path: "/api/auth/login", access: "public" },
  { name: "GET /api/auth/me", method: "get", path: "/api/auth/me", access: ["ADMIN", "EMPLOYEE"], mustChange: true },
  {
    name: "POST /api/auth/change-password",
    method: "post",
    path: "/api/auth/change-password",
    access: ["ADMIN", "EMPLOYEE"],
    mustChange: true,
  },
  { name: "GET /api/categories", method: "get", path: "/api/categories", access: ["ADMIN", "EMPLOYEE"] },
  { name: "POST /api/categories", method: "post", path: "/api/categories", access: ["ADMIN"] },
  { name: "PUT /api/categories/1", method: "put", path: "/api/categories/1", access: ["ADMIN"] },
  { name: "DELETE /api/categories/1", method: "delete", path: "/api/categories/1", access: ["ADMIN"] },
  { name: "GET /api/assets", method: "get", path: "/api/assets", access: ["ADMIN", "EMPLOYEE"] },
  { name: "POST /api/assets", method: "post", path: "/api/assets", access: ["ADMIN"] },
  { name: "GET /api/assets/1", method: "get", path: "/api/assets/1", access: ["ADMIN", "EMPLOYEE"] },
  { name: "PUT /api/assets/1", method: "put", path: "/api/assets/1", access: ["ADMIN"] },
  { name: "DELETE /api/assets/1", method: "delete", path: "/api/assets/1", access: ["ADMIN"] },
  // Placeholders: they prove the mount order that every non-auth router must use.
  { name: "GET /api/_placeholder/any", method: "get", path: "/api/_placeholder/any", access: ["ADMIN", "EMPLOYEE"] },
  { name: "GET /api/_placeholder/admin", method: "get", path: "/api/_placeholder/admin", access: ["ADMIN"] },
];

// The real app, with two placeholder routes in front of it. The placeholders use
// the real middleware in the order the docs require for every non-auth router.
function buildApp() {
  const outer = express();
  outer.use(requestId);
  const placeholder = Router();
  const ok: RequestHandler = (_req, res) => {
    res.json({ success: true });
  };
  placeholder.use(createAuthenticate({ secret: env.JWT_SECRET }), requirePasswordChanged);
  placeholder.get("/any", ok);
  placeholder.get("/admin", requireRole("ADMIN"), ok);
  outer.use("/api/_placeholder", placeholder);
  outer.use(errorHandler);
  outer.use(createApp(env, testAppOptions()));
  return outer;
}

let app: ReturnType<typeof buildApp>;
let counter = 0;

beforeEach(async () => {
  await resetDb();
  app = buildApp();
});

async function tokenForNewUser(role: Role, options: { mustChangePassword?: boolean; isActive?: boolean } = {}) {
  counter += 1;
  const user = await prisma.user.create({
    data: { name: "Test User", email: `user${counter}@test.local`, passwordHash: "not-a-real-hash", passwordChangedAt: new Date(Date.now() - 60_000), role, ...options },
  });
  return signToken({ userId: user.id, secret: env.JWT_SECRET, expiresIn: "8h", now: new Date() });
}

function call(row: Row, token?: string) {
  const req = request(app)[row.method](row.path);
  if (token) req.set("Authorization", `Bearer ${token}`);
  return row.method === "post" || row.method === "put" ? req.send({}) : req;
}

function expectPassed(res: request.Response) {
  expect([401, 403]).not.toContain(res.status);
}

describe.each(ROWS)("$name", (row) => {
  if (row.access === "public") {
    it("needs no token", async () => {
      expectPassed(await call(row));
    });
  } else {
    const allowed = row.access;

    it("gives 401 without a token", async () => {
      const res = await call(row);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    });

    it("gives 401 for a malformed token", async () => {
      expect((await call(row, "not-a-token")).status).toBe(401);
    });

    it("gives 401 for an inactive user", async () => {
      expect((await call(row, await tokenForNewUser("ADMIN", { isActive: false }))).status).toBe(401);
    });

    for (const role of ROLES.filter((r) => !allowed.includes(r))) {
      it(`gives 403 FORBIDDEN for ${role}`, async () => {
        const res = await call(row, await tokenForNewUser(role));
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("FORBIDDEN");
      });
    }

    for (const role of allowed) {
      it(`lets ${role} in`, async () => {
        expectPassed(await call(row, await tokenForNewUser(role)));
      });
    }

    for (const role of ROLES) {
      if (row.mustChange) {
        it(`lets ${role} who must change the password in`, async () => {
          expectPassed(await call(row, await tokenForNewUser(role, { mustChangePassword: true })));
        });
      } else {
        // Also for the wrong role: the password check comes before the role check.
        it(`gives 403 PASSWORD_CHANGE_REQUIRED for ${role} who must change the password`, async () => {
          const res = await call(row, await tokenForNewUser(role, { mustChangePassword: true }));
          expect(res.status).toBe(403);
          expect(res.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
        });
      }
    }
  }
});
