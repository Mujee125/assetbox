import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { AssetFields, Field } from "../components/AssetFields";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "../components/styles";
import { getApiError } from "../lib/apiError";
import { CONDITION_LABELS } from "../lib/assetLabels";
import { ASSET_LIST_PATH, assetDetailPath } from "../lib/assetPaths";
import { ASSET_CONDITIONS, createAsset } from "../lib/assetsApi";
import { listCategories, type Category } from "../lib/categoriesApi";
import { queryKeys } from "../lib/queryKeys";
import { assetCreateSchema, buildCreatePayload, type AssetCreateValues } from "../schemas/asset";

// Server messages that name one of these fields are shown under that field.
const FORM_FIELDS = [
  "name",
  "categoryId",
  "serialNumber",
  "purchaseDate",
  "purchasePrice",
  "condition",
  "notes",
] as const satisfies readonly (keyof AssetCreateValues)[];

function AssetCreateForm({ categories }: { categories: Category[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [banner, setBanner] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<AssetCreateValues>({
    resolver: zodResolver(assetCreateSchema),
    defaultValues: {
      name: "",
      categoryId: "",
      serialNumber: "",
      purchaseDate: "",
      purchasePrice: "",
      condition: "GOOD",
      notes: "",
    },
  });

  async function onSubmit(values: AssetCreateValues) {
    setBanner(null);
    try {
      const asset = await createAsset(buildCreatePayload(values));
      void queryClient.invalidateQueries({ queryKey: queryKeys.assets.all });
      navigate(assetDetailPath(asset.id));
    } catch (error) {
      const info = getApiError(error);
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="asset-condition"
          label="Condition"
          hint="Good and Fair start Available. Damaged and Needs repair start Under repair and need notes."
          error={errors.condition?.message}
        >
          {(control) => (
            <select {...control} className={inputClass} {...register("condition")}>
              {ASSET_CONDITIONS.map((condition) => (
                <option key={condition} value={condition}>
                  {CONDITION_LABELS[condition]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field id="asset-notes" label="Notes (optional for Good and Fair)" error={errors.notes?.message}>
            {(control) => <textarea {...control} rows={3} className={inputClass} {...register("notes")} />}
          </Field>
        </div>
      </div>
      {banner && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">
          {banner}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
          {isSubmitting ? "Creating..." : "Create asset"}
        </button>
        <Link to={ASSET_LIST_PATH} className={secondaryButtonClass}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function AssetCreatePage() {
  const query = useQuery({ queryKey: queryKeys.categories, queryFn: listCategories });
  const categories = query.data;
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">New asset</h1>
      <div className="mt-4">
        {query.isPending && (
          <p role="status" className="text-gray-600">
            Loading categories...
          </p>
        )}
        {query.isError && !categories && (
          <div role="alert" className="rounded-lg bg-white p-6 text-center shadow">
            <p className="text-sm text-gray-700">{getApiError(query.error).message}</p>
            <button type="button" onClick={() => void query.refetch()} className={`mt-4 ${primaryButtonClass}`}>
              Try again
            </button>
          </div>
        )}
        {categories && categories.length === 0 && (
          <div className="rounded-lg bg-white p-6 text-center shadow">
            <p className="text-sm text-gray-700">An asset needs a category, and there are none yet.</p>
            <Link to="/categories" className={`mt-4 inline-block ${primaryButtonClass}`}>
              Create a category first
            </Link>
          </div>
        )}
        {categories && categories.length > 0 && <AssetCreateForm categories={categories} />}
      </div>
    </section>
  );
}
