import { Router } from "express";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/authenticate";
import { validateBody } from "../middleware/validate";
import { changePasswordSchema, loginSchema } from "../schemas/auth";
import type { ChangePasswordInput, LoginInput } from "../schemas/auth";
import type { AuthService } from "../services/authService";
import { sendSuccess } from "../utils/response";

type AuthRouterOptions = {
  authService: AuthService;
  authenticate: RequestHandler;
  loginLimiter: RequestHandler;
  changePasswordLimiter: RequestHandler;
};

/**
 * The /auth routes. This router uses only authenticate: login is open, and
 * /me and /change-password must stay reachable for users who still have to
 * change their password. The handlers only read the request, call the
 * service and send the answer.
 */
export function createAuthRouter({
  authService,
  authenticate,
  loginLimiter,
  changePasswordLimiter,
}: AuthRouterOptions) {
  const router = Router();

  // The limiter runs first, so even bad bodies count as failed attempts.
  router.post("/login", loginLimiter, validateBody(loginSchema), async (req, res) => {
    const { email, password } = req.body as LoginInput;
    sendSuccess(res, await authService.login(email, password));
  });

  router.get("/me", authenticate, async (_req, res) => {
    sendSuccess(res, await authService.getMe(getAuthUser(res).id));
  });

  router.post(
    "/change-password",
    authenticate,
    changePasswordLimiter,
    validateBody(changePasswordSchema),
    async (req, res) => {
      const input = req.body as ChangePasswordInput;
      sendSuccess(res, await authService.changePassword(getAuthUser(res).id, input));
    },
  );

  return router;
}
