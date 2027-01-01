import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { AssetFields } from "../components/AssetFields";
import { AssetNotFound } from "../components/AssetNotFound";
import { QueryError } from "../components/QueryError";
import { primaryButtonClass, secondaryButtonClass } from "../components/styles";
import { getApiError } from "../lib/apiError";
import { assetDetailPath } from "../lib/assetPaths";
import { getAsset, updateAsset, type AssetDetail } from "../lib/assetsApi";
import { listCategories, type Category } from "../lib/categoriesApi";
import { parseId } from "../lib/ids";
import { queryKeys } from "../lib/queryKeys";
import {
  assetEditSchema,
  assetToEditValues,
  buildUpdatePayload,
  type AssetEditValues,
} from "../schemas/asset";

// Server messages that name one of these fields are shown under that field.
const FORM_FIELDS = [
  "name",
  "categoryId",
  "serialNumber",
  "purchaseDate",
  "purchasePrice",
] as const satisfies readonly (keyof AssetEditValues)[];

function AssetEditForm({ asset, categories }: { asset: AssetDetail; categories: Category[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // What the user saw when the form opened. A background refresh must not change it.
  const [initial] = useState(() => assetToEditValues(asset));
  const [banner, setBanner] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<AssetEditValues>({
    resolver: zodResolver(assetEditSchema),
    defaultValues: initial,
  });

  async function onSubmit(values: AssetEditValues) {
    setBanner(null);
    const payload = buildUpdatePayload(initial, values);
    if (payload === null) {
      // Nothing changed: no request.
      navigate(assetDetailPath(asset.id));
      return;
    }
    try {
      await updateAsset(asset.id, payload);
      // Wait for the fresh data, so the detail page never shows the old values.
      await queryClient.invalidateQueries({ queryKey: queryKeys.assets.all });
      navigate(assetDetailPath(asset.id));
    } catch (error) {
      const info = getApiError(error);
      if (info.status === 404) {
        // Deleted while the form was open: reloading the asset shows the "not found" screen.
        void queryClient.invalidateQueries({ queryKey: queryKeys.assets.detail(asset.id) });
        return;
      }
      const named = FORM_FIELDS.filter((field) => info.fieldErrors[field] !== undefined);
      for (const field of named) setError(field, { message: info.fieldErrors[field] });
      const first = named[0];
      if (first) setFocus(first);
      else setBanner(info.message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 rounded-lg bg-white p-4 shadow">
      <AssetFields
        register={(name) => register(name)}
        errors={{
          name: errors.name?.message,
          categoryId: errors.categoryId?.message,
          serialNumber: errors.serialNumber?.message,
          purchaseDate: errors.purchaseDate?.message,
          purchasePrice: errors.purchasePrice?.message,
        }}
        categories={categories}
      />
      <p className="text-xs text-gray-500">Status and condition cannot be changed here.</p>
      {banner && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">
          {banner}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
          {isSubmitting ? "Saving..." : "Save changes"}
        </button>
        <Link to={assetDetailPath(asset.id)} className={secondaryButtonClass}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

function AssetEditLoader({ id }: { id: number }) {
  const assetQuery = useQuery({ queryKey: queryKeys.assets.detail(id), queryFn: () => getAsset(id) });
  const categoryQuery = useQuery({ queryKey: queryKeys.categories, queryFn: listCategories });

  // A 404 wins over old cached data.
  if (assetQuery.isError && getApiError(assetQuery.error).status === 404) return <AssetNotFound />;

  const asset = assetQuery.data;
  const categories = categoryQuery.data;

  let content;
  if (!asset && assetQuery.isError) {
    content = <QueryError message={getApiError(assetQuery.error).message} onRetry={() => void assetQuery.refetch()} />;
  } else if (!categories && categoryQuery.isError) {
    content = (
      <QueryError message={getApiError(categoryQuery.error).message} onRetry={() => void categoryQuery.refetch()} />
    );
  } else if (!asset || !categories) {
    content = (
      <p role="status" className="text-gray-600">
        Loading asset...
      </p>
    );
  } else {
    content = <AssetEditForm asset={asset} categories={categories} />;
  }

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Edit asset</h1>
      {asset && <p className="break-words text-sm text-gray-600">{asset.assetTag}</p>}
      <div className="mt-4">{content}</div>
    </section>
  );
}

export function AssetEditPage() {
  const params = useParams();
  const id = parseId(params.id);
  if (id === null) return <AssetNotFound />;
  return <AssetEditLoader id={id} />;
}
