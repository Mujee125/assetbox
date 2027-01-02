import type { AssetListParams } from "./assetsApi";

// The only place where query keys are written. Later stories add their keys here.
// Every asset query starts with "assets", so one invalidation of assets.all
// refreshes the list and the detail pages together.
export const queryKeys = {
  categories: ["categories"] as const,
  assets: {
    all: ["assets"] as const,
    list: (params: AssetListParams) => ["assets", "list", params] as const,
    detail: (id: number) => ["assets", "detail", id] as const,
  },
};
