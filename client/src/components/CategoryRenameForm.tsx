import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { getApiError } from "../lib/apiError";
import { renameCategory, type Category } from "../lib/categoriesApi";
import { queryKeys } from "../lib/queryKeys";
import { categoryFormSchema, type CategoryFormValues } from "../schemas/category";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "./styles";

type CategoryRenameFormProps = { category: Category; onClose: () => void };

// Inline rename. Enter saves, Esc or Cancel closes without saving.
export function CategoryRenameForm({ category, onClose }: CategoryRenameFormProps) {
  const queryClient = useQueryClient();
  const errorId = `rename-${category.id}-error`;
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: category.name },
  });

  useEffect(() => {
    setFocus("name", { shouldSelect: true });
  }, [setFocus]);

  async function onSubmit(values: CategoryFormValues) {
    // The exact same name: nothing to save, no request.
    if (values.name === category.name) {
      onClose();
      return;
    }
    try {
      await renameCategory(category.id, values.name);
      onClose();
    } catch (error) {
      const info = getApiError(error);
      setError("name", { message: info.fieldErrors.name ?? info.message });
      setFocus("name");
    } finally {
      // After a failure (for example 404) the list may be out of date too.
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex w-full flex-wrap items-start gap-2">
      <div className="min-w-0 flex-1 basis-48">
        <input
          type="text"
          autoComplete="off"
          aria-label={`New name for ${category.name}`}
          className={inputClass}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? errorId : undefined}
          {...register("name")}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onClose();
            }
          }}
        />
        {errors.name && (
          <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">
            {errors.name.message}
          </p>
        )}
      </div>
      <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
        {isSubmitting ? "Saving..." : "Save"}
      </button>
      <button type="button" onClick={onClose} disabled={isSubmitting} className={secondaryButtonClass}>
        Cancel
      </button>
    </form>
  );
}
