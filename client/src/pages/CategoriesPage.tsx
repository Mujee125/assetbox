import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CategoryCreateForm } from "../components/CategoryCreateForm";
import { CategoryRow } from "../components/CategoryRow";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { primaryButtonClass } from "../components/styles";
import { getApiError } from "../lib/apiError";
import { listCategories, removeCategory, type Category } from "../lib/categoriesApi";
import { queryKeys } from "../lib/queryKeys";

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.categories, queryFn: listCategories });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: removeCategory,
    onSuccess: () => {
      setDeleteTarget(null);
      setBanner(null);
    },
    onError: (error) => {
      // 409 (used by assets) and 404 (already gone) show the server's message.
      setDeleteTarget(null);
      setBanner(getApiError(error).message);
    },
    onSettled: () => {
      // Success or failure, the list may have changed: load it again.
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
    },
  });

  function askToDelete(category: Category) {
    setBanner(null);
    setDeleteTarget(category);
  }

  function cancelDelete() {
    if (!deleteMutation.isPending) setDeleteTarget(null);
  }

  const categories = query.data;

  return (
    <section>
      <h1 className="text-2xl font-bold">Categories</h1>
      <p className="mt-1 text-sm text-gray-600">Group your equipment. A category that assets use cannot be deleted.</p>

      <div className="mt-4">
        <CategoryCreateForm />
      </div>

      {banner && (
        <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-800">
          {banner}
        </p>
      )}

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
          <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-600 shadow">
            No categories yet. Add the first one above.
          </p>
        )}

        {categories && categories.length > 0 && (
          <ul className="divide-y divide-gray-200 rounded-lg bg-white shadow">
            {categories.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                editing={editingId === category.id}
                onEdit={() => setEditingId(category.id)}
                onStopEditing={() => setEditingId(null)}
                onDelete={() => askToDelete(category)}
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete category?"
        confirmLabel="Delete"
        busy={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        onCancel={cancelDelete}
      >
        <p className="break-words">
          Delete the category &quot;{deleteTarget?.name}&quot;? This cannot be undone.
        </p>
      </ConfirmDialog>
    </section>
  );
}
