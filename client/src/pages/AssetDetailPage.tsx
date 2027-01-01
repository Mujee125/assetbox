import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useAuth } from "../auth/useAuth";
import { AssetNotFound } from "../components/AssetNotFound";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { QueryError } from "../components/QueryError";
import { dangerOutlineButtonClass, secondaryButtonClass } from "../components/styles";
import { getApiError } from "../lib/apiError";
import { CONDITION_LABELS, STATUS_LABELS } from "../lib/assetLabels";
import { ASSET_LIST_PATH, assetEditPath } from "../lib/assetPaths";
import { getAsset, removeAsset } from "../lib/assetsApi";
import { formatDateOnly } from "../lib/dates";
import { parseId } from "../lib/ids";
import { queryKeys } from "../lib/queryKeys";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-sm font-medium text-gray-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-gray-900 sm:col-span-2 sm:mt-0">{children}</dd>
    </div>
  );
}

function AssetDetailView({ id }: { id: number }) {
  const { state } = useAuth();
  const isAdmin = state.status === "authenticated" && state.user.role === "ADMIN";
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const query = useQuery({ queryKey: queryKeys.assets.detail(id), queryFn: () => getAsset(id) });

  const deleteMutation = useMutation({
    mutationFn: () => removeAsset(id),
    onSuccess: () => {
      // "replace": the Back button must not return to an asset that no longer exists.
      navigate(ASSET_LIST_PATH, { replace: true });
      queryClient.removeQueries({ queryKey: queryKeys.assets.detail(id) });
      // Mark lists stale without loading them now (the deleted id would answer 404).
      void queryClient.invalidateQueries({ queryKey: queryKeys.assets.all, refetchType: "none" });
    },
    onError: (error) => {
      // 409 (checked out) and 404 (already gone): show the server's message, then reload the real state.
      setDeleteOpen(false);
      setBanner(getApiError(error).message);
      void queryClient.invalidateQueries({ queryKey: queryKeys.assets.detail(id) });
    },
  });

  // A 404 wins over old cached data: a deleted asset must never show its old values.
  if (query.isError && getApiError(query.error).status === 404) return <AssetNotFound />;

  const asset = query.data;
  if (!asset) {
    if (query.isPending) {
      return (
        <p role="status" className="text-gray-600">
          Loading asset...
        </p>
      );
    }
    return <QueryError message={getApiError(query.error).message} onRetry={() => void query.refetch()} />;
  }

  const checkedOut = asset.status === "CHECKED_OUT";

  return (
    <section className="mx-auto max-w-2xl">
      <Link to={ASSET_LIST_PATH} className="text-sm font-medium text-blue-700 hover:underline">
        &larr; Back
      </Link>
      <h1 className="mt-2 break-words text-2xl font-bold">{asset.name}</h1>
      <p className="text-sm text-gray-600">{asset.assetTag}</p>

      {banner && (
        <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-800">
          {banner}
        </p>
      )}

      <dl className="mt-4 divide-y divide-gray-200 rounded-lg bg-white shadow">
        <Row label="Category">{asset.category.name}</Row>
        <Row label="Status">{STATUS_LABELS[asset.status]}</Row>
        <Row label="Condition">{CONDITION_LABELS[asset.condition]}</Row>
        {isAdmin && (
          <>
            <Row label="Serial number">{asset.serialNumber ?? "-"}</Row>
            <Row label="Purchase date">{asset.purchaseDate ? formatDateOnly(asset.purchaseDate) : "-"}</Row>
            <Row label="Purchase price">{asset.purchasePrice ?? "-"}</Row>
          </>
        )}
      </dl>

      {isAdmin && (
        <div className="mt-4">
          <div className="flex flex-wrap gap-2">
            <Link to={assetEditPath(asset.id)} className={secondaryButtonClass}>
              Edit
            </Link>
            <button
              type="button"
              disabled={checkedOut}
              aria-describedby={checkedOut ? "delete-hint" : undefined}
              onClick={() => {
                setBanner(null);
                setDeleteOpen(true);
              }}
              className={dangerOutlineButtonClass}
            >
              Delete
            </button>
          </div>
          {checkedOut && (
            <p id="delete-hint" className="mt-2 text-xs text-gray-500">
              This asset is checked out, so it cannot be deleted.
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete asset?"
        confirmLabel="Delete"
        busy={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteOpen(false);
        }}
      >
        <p className="break-words">
          Delete &quot;{asset.name}&quot; ({asset.assetTag})? It will disappear from the lists. This cannot be undone here.
        </p>
      </ConfirmDialog>
    </section>
  );
}

export function AssetDetailPage() {
  const params = useParams();
  const id = parseId(params.id);
  // A bad id such as "abc" is answered here, before any request.
  if (id === null) return <AssetNotFound />;
  return <AssetDetailView id={id} />;
}
