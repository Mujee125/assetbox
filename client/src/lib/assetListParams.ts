import type { AssetCondition, AssetListParams, AssetStatus } from "./assetsApi";
import { parseId } from "./ids";

// Pure helpers for the asset list page. No React here, so they are easy to test.

export const LIST_PAGE_SIZE = 10;
// The same limit as the server. The search box uses it as maxLength.
export const SEARCH_MAX_LENGTH = 100;

export type AssetFilters = {
  q: string;
  status: AssetStatus | "";
  condition: AssetCondition | "";
  categoryId: string;
};

export const EMPTY_FILTERS: AssetFilters = { q: "", status: "", condition: "", categoryId: "" };

// The server rejects control characters in q with a 400, so a pasted tab becomes
// a space here. Then the text is trimmed, like the server does.
export function cleanSearch(text: string): string {
  return text.replace(/\p{Cc}/gu, " ").trim();
}

// Turns the form state into the request. An empty value is not sent at all.
export function buildListParams(filters: AssetFilters, page: number): AssetListParams {
  const params: AssetListParams = { page, pageSize: LIST_PAGE_SIZE };
  const q = cleanSearch(filters.q);
  if (q !== "") params.q = q;
  if (filters.status !== "") params.status = filters.status;
  if (filters.condition !== "") params.condition = filters.condition;
  const categoryId = parseId(filters.categoryId);
  if (categoryId !== null) params.categoryId = categoryId;
  return params;
}

// True when the request narrows the list. Used to choose the empty-state text.
export function hasActiveFilters(filters: AssetFilters): boolean {
  const params = buildListParams(filters, 1);
  return (
    params.q !== undefined ||
    params.status !== undefined ||
    params.condition !== undefined ||
    params.categoryId !== undefined
  );
}

// At least 1 page, even for an empty list.
export function pageCount(total: number, pageSize: number): number {
  if (pageSize < 1 || total < 1) return 1;
  return Math.ceil(total / pageSize);
}

