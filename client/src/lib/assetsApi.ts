import { api, type ApiSuccess } from "./api";

export const ASSET_STATUSES = ["AVAILABLE", "CHECKED_OUT", "UNDER_REPAIR", "RETIRED"] as const;
export const ASSET_CONDITIONS = ["GOOD", "FAIR", "DAMAGED", "NEEDS_REPAIR"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

// What an employee gets. An admin gets the same plus the three optional fields.
// Money is a decimal string ("1500.00") and the purchase date is "YYYY-MM-DD".
export type AssetDetail = {
  id: number;
  assetTag: string;
  name: string;
  status: AssetStatus;
  condition: AssetCondition;
  category: { id: number; name: string };
  serialNumber?: string | null;
  purchaseDate?: string | null;
  purchasePrice?: string | null;
};

export type CreateAssetPayload = {
  name: string;
  categoryId: number;
  serialNumber?: string | null;
  purchaseDate?: string | null;
  purchasePrice?: string | null;
  condition?: AssetCondition;
  notes?: string | null;
};

// PUT with partial-update meaning: a field that is left out stays unchanged,
// null clears an optional field. name and categoryId are never null.
export type UpdateAssetPayload = {
  name?: string;
  categoryId?: number;
  serialNumber?: string | null;
  purchaseDate?: string | null;
  purchasePrice?: string | null;
};

export async function getAsset(id: number): Promise<AssetDetail> {
  const response = await api.get<ApiSuccess<AssetDetail>>(`/assets/${id}`);
  return response.data.data;
}

export async function createAsset(payload: CreateAssetPayload): Promise<AssetDetail> {
  const response = await api.post<ApiSuccess<AssetDetail>>("/assets", payload);
  return response.data.data;
}

export async function updateAsset(id: number, payload: UpdateAssetPayload): Promise<AssetDetail> {
  const response = await api.put<ApiSuccess<AssetDetail>>(`/assets/${id}`, payload);
  return response.data.data;
}

export async function removeAsset(id: number): Promise<void> {
  await api.delete(`/assets/${id}`);
}

// One row of the list. It has no purchase date and no price. Only an admin
// gets the serial number.
export type AssetListItem = Omit<AssetDetail, "purchaseDate" | "purchasePrice">;

export type AssetListMeta = { page: number; pageSize: number; total: number };

export type AssetListResult = { items: AssetListItem[]; meta: AssetListMeta };

// Only the keys the server accepts. Empty filters are left out, not sent empty.
export type AssetListParams = {
  q?: string;
  status?: AssetStatus;
  condition?: AssetCondition;
  categoryId?: number;
  page: number;
  pageSize: number;
};

export async function listAssets(params: AssetListParams): Promise<AssetListResult> {
  const response = await api.get<ApiSuccess<AssetListItem[]> & { meta: AssetListMeta }>("/assets", { params });
  return { items: response.data.data, meta: response.data.meta };
}
