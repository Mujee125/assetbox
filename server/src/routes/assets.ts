import { Router } from "express";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/authenticate";
import { requirePasswordChanged } from "../middleware/requirePasswordChanged";
import { requireRole } from "../middleware/requireRole";
import { getValidated, validateBody, validateParams, validateQuery } from "../middleware/validate";
import { createAssetSchema, updateAssetSchema } from "../schemas/asset";
import type { CreateAssetInput, UpdateAssetInput } from "../schemas/asset";
import { listAssetsQuerySchema } from "../schemas/assetList";
import type { ListAssetsQuery } from "../schemas/assetList";
import { idParams } from "../schemas/common";
import type { AssetService } from "../services/assetService";
import { sendSuccess } from "../utils/response";

type AssetsRouterOptions = { assetService: AssetService; authenticate: RequestHandler };

/**
 * The /assets routes. Order for every router: authenticate, then
 * requirePasswordChanged, then the role. Any signed-in user may list and read
 * assets (the service gives an employee the reduced field set and hides RETIRED
 * and deleted assets). Only ADMIN writes, and the role check comes before
 * validation, so an employee gets 403.
 */
export function createAssetsRouter({ assetService, authenticate }: AssetsRouterOptions) {
  const router = Router();
  router.use(authenticate, requirePasswordChanged);

  router.get("/", validateQuery(listAssetsQuerySchema), async (_req, res) => {
    const query = getValidated<ListAssetsQuery>(res, "query");
    const { items, total } = await assetService.list(query, getAuthUser(res).role);
    sendSuccess(res, items, { meta: { page: query.page, pageSize: query.pageSize, total } });
  });

  router.post("/", requireRole("ADMIN"), validateBody(createAssetSchema), async (req, res) => {
    const input = req.body as CreateAssetInput;
    sendSuccess(res, await assetService.create(input, getAuthUser(res).id), { status: 201 });
  });

  router.get("/:id", validateParams(idParams), async (_req, res) => {
    const { id } = getValidated<{ id: number }>(res, "params");
    sendSuccess(res, await assetService.getById(id, getAuthUser(res).role));
  });

  router.put("/:id", requireRole("ADMIN"), validateParams(idParams), validateBody(updateAssetSchema), async (req, res) => {
    const { id } = getValidated<{ id: number }>(res, "params");
    sendSuccess(res, await assetService.update(id, req.body as UpdateAssetInput));
  });

  router.delete("/:id", requireRole("ADMIN"), validateParams(idParams), async (_req, res) => {
    const { id } = getValidated<{ id: number }>(res, "params");
    sendSuccess(res, await assetService.remove(id));
  });

  return router;
}
