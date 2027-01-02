import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/useAuth";
import { AssetListResults } from "../components/AssetListResults";
import { Pagination } from "../components/Pagination";
import { QueryError } from "../components/QueryError";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "../components/styles";
import { getApiError } from "../lib/apiError";
import { CONDITION_LABELS, STATUS_LABELS } from "../lib/assetLabels";
import {
  SEARCH_MAX_LENGTH,
  buildListParams,
  hasActiveFilters,
  pageCount,
  type AssetFilters,
} from "../lib/assetListParams";
import { ASSET_CONDITIONS, ASSET_STATUSES, listAssets } from "../lib/assetsApi";
import { listCategories } from "../lib/categoriesApi";
import { queryKeys } from "../lib/queryKeys";
import { useDebouncedValue } from "../lib/useDebouncedValue";

const SEARCH_DELAY_MS = 300;

// Picks the option that equals the value, so the dropdown value is typed without a cast.
function pick<T extends string>(options: readonly T[], value: string): T | "" {
  return options.find((option) => option === value) ?? "";
}

const emptyBoxClass = "rounded-lg bg-white p-6 text-center text-sm text-gray-600 shadow";
const labelClass = "block text-sm font-medium text-gray-700";

export function AssetListPage() {
  const { state } = useAuth();
  const isAdmin = state.status === "authenticated" && state.user.role === "ADMIN";

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AssetFilters["status"]>("");
  const [condition, setCondition] = useState<AssetFilters["condition"]>("");
  const [categoryId, setCategoryId] = useState("");

  const [debouncedSearch, setDebouncedSearchNow] = useDebouncedValue(search, SEARCH_DELAY_MS);
  const filters: AssetFilters = { q: debouncedSearch, status, condition, categoryId };
  const firstPageParams = buildListParams(filters, 1);
  const filterKey = JSON.stringify(firstPageParams);

  // The page belongs to the filters it was chosen for. When the filters change, the stored
  // page is replaced by page 1 (state adjusted during render, so no effect is needed).
  // Without the replacement, going back to an old filter would bring back its old page.
  const [pageState, setPageState] = useState({ page: 1, key: filterKey });
  if (pageState.key !== filterKey) {
    setPageState({ page: 1, key: filterKey });
  }
  const page = pageState.key === filterKey ? pageState.page : 1;
  const params = { ...firstPageParams, page };

  const listQuery = useQuery({
    queryKey: queryKeys.assets.list(params),
    queryFn: () => listAssets(params),
    placeholderData: keepPreviousData,
  });
  // The category filter is optional: if this request fails the list still works.
  const categoriesQuery = useQuery({ queryKey: queryKeys.categories, queryFn: listCategories });
  const categories = categoriesQuery.data ?? [];
  // A chosen category that is no longer in the options must not look like "All categories".
  const categoryMissing = categoryId !== "" && !categories.some((category) => String(category.id) === categoryId);

  // The server hides RETIRED assets from an employee, so the filter does not offer it.
  const statusOptions = ASSET_STATUSES.filter((option) => isAdmin || option !== "RETIRED");

  // Clears everything at once, including the debounced search, so the unfiltered
  // list is requested without the 300 ms wait. The page returns to 1 with the key.
  function clearFilters() {
    setSearch("");
    setDebouncedSearchNow("");
    setStatus("");
    setCondition("");
    setCategoryId("");
  }

  function goToPage(next: number) {
    setPageState({ page: next, key: filterKey });
  }

  const data = listQuery.data;
  let results: ReactNode;
  if (listQuery.isError) {
    results = <QueryError message={getApiError(listQuery.error).message} onRetry={() => void listQuery.refetch()} />;
  } else if (!data) {
    results = (
      <p role="status" className="text-gray-600">
        Loading assets...
      </p>
    );
  } else if (data.items.length === 0 && page > 1 && data.meta.total > 0) {
    results = (
      <div className={emptyBoxClass}>
        <p>This page is empty. The list has fewer pages now.</p>
        <button type="button" onClick={() => goToPage(1)} className={`mt-4 ${secondaryButtonClass}`}>
          Go to first page
        </button>
      </div>
    );
  } else if (data.items.length === 0 && hasActiveFilters(filters)) {
    results = (
      <div className={emptyBoxClass}>
        <p>No assets match your search or filters.</p>
        <button type="button" onClick={clearFilters} className={`mt-4 ${secondaryButtonClass}`}>
          Clear filters
        </button>
      </div>
    );
  } else if (data.items.length === 0) {
    results = (
      <div className={emptyBoxClass}>
        <p>No assets yet.</p>
        {isAdmin && (
          <Link to="/assets/new" className={`mt-4 inline-block ${primaryButtonClass}`}>
            Add asset
          </Link>
        )}
      </div>
    );
  } else {
    const totalPages = pageCount(data.meta.total, data.meta.pageSize);
    results = (
      <>
        <p className="mb-2 text-sm text-gray-600" aria-live="polite">
          {data.meta.total === 1 ? "1 asset" : `${data.meta.total} assets`}
        </p>
        <AssetListResults items={data.items} showSerial={isAdmin} />
        {totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            busy={listQuery.isPlaceholderData}
            onPageChange={goToPage}
          />
        )}
      </>
    );
  }

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Assets</h1>
        {isAdmin && (
          <Link to="/assets/new" className={`inline-block ${primaryButtonClass}`}>
            Add asset
          </Link>
        )}
      </div>

      <form
        role="search"
        aria-label="Filter assets"
        onSubmit={(event) => event.preventDefault()}
        className="mt-4 space-y-3 rounded-lg bg-white p-4 shadow"
      >
        <div>
          <label htmlFor="asset-search" className={labelClass}>
            Search
          </label>
          <input
            id="asset-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={SEARCH_MAX_LENGTH}
            autoComplete="off"
            placeholder={isAdmin ? "Name, tag or serial number" : "Name or tag"}
            className={`mt-1 ${inputClass}`}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="asset-status" className={labelClass}>
              Status
            </label>
            <select
              id="asset-status"
              value={status}
              onChange={(event) => setStatus(pick(statusOptions, event.target.value))}
              className={`mt-1 ${inputClass}`}
            >
              <option value="">All statuses</option>
              {statusOptions.map((option) => (
                <option key={option} value={option}>
                  {STATUS_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="asset-category" className={labelClass}>
              Category
            </label>
            <select
              id="asset-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className={`mt-1 ${inputClass}`}
            >
              <option value="">All categories</option>
              {categoryMissing && <option value={categoryId}>Unavailable category</option>}
              {categories.map((category) => (
                <option key={category.id} value={String(category.id)}>
                  {category.name}
                </option>
              ))}
            </select>
            {categoriesQuery.isError && (
              <p className="mt-1 text-xs text-gray-500">Categories could not be loaded.</p>
            )}
          </div>
          <div>
            <label htmlFor="asset-condition" className={labelClass}>
              Condition
            </label>
            <select
              id="asset-condition"
              value={condition}
              onChange={(event) => setCondition(pick(ASSET_CONDITIONS, event.target.value))}
              className={`mt-1 ${inputClass}`}
            >
              <option value="">All conditions</option>
              {ASSET_CONDITIONS.map((option) => (
                <option key={option} value={option}>
                  {CONDITION_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>

      <div className="mt-4" aria-busy={listQuery.isPlaceholderData}>
        {results}
      </div>
    </section>
  );
}
