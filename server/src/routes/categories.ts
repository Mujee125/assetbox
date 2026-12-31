import { Router } from "express";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/authenticate";
import { requirePasswordChanged } from "../middleware/requirePasswordChanged";
import { requireRole } from "../middleware/requireRole";
import { getValidated, validateBody, validateParams, validateQuery } from "../middleware/validate";
import { idParams } from "../schemas/common";
import { categoryBodySchema, categoryListQuerySchema } from "../schemas/category";
import type { CategoryBody } from "../schemas/category";
import type { CategoryService } from "../services/categoryService";
import { sendSuccess } from "../utils/response";

type CategoriesRouterOptions = { categoryService: CategoryService; authenticate: RequestHandler };

/**
 * The /categories routes. Order for every router: authenticate, then
 * requirePasswordChanged, then the role. Everyone signed in may read; only
 * ADMIN writes. The role check comes before validation, so an employee gets 403.
 */
export function createCategoriesRouter({ categoryService, authenticate }: CategoriesRouterOptions) {
  const router = Router();
  router.use(authenticate, requirePasswordChanged);

  router.get("/", validateQuery(categoryListQuerySchema), async (_req, res) => {
    sendSuccess(res, await categoryService.list(getAuthUser(res).role === "ADMIN"));
  });

  router.post("/", requireRole("ADMIN"), validateBody(categoryBodySchema), async (req, res) => {
    const { name } = req.body as CategoryBody;
    sendSuccess(res, await categoryService.create(name), { status: 201 });
  });

  router.put("/:id", requireRole("ADMIN"), validateParams(idParams), validateBody(categoryBodySchema), async (req, res) => {
    const { id } = getValidated<{ id: number }>(res, "params");
    const { name } = req.body as CategoryBody;
    sendSuccess(res, await categoryService.rename(id, name));
  });

  router.delete("/:id", requireRole("ADMIN"), validateParams(idParams), async (_req, res) => {
    const { id } = getValidated<{ id: number }>(res, "params");
    sendSuccess(res, await categoryService.remove(id));
  });

  return router;
}
