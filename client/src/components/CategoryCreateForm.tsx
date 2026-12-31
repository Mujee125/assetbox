import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { createCategory } from "../lib/categoriesApi";
import { getApiError } from "../lib/apiError";
import { queryKeys } from "../lib/queryKeys";
import { categoryFormSchema, type CategoryFormValues } from "../schemas/category";
import { inputClass, primaryButtonClass } from "./styles";

export function CategoryCreateForm() {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: "" },
  });

  async function onSubmit(values: CategoryFormValues) {
    try {
      await createCategory(values.name);
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
      reset();
      setFocus("name");
    } catch (error) {
      // A duplicate (409) or a validation error (400) arrives as a message for this field.
      const info = getApiError(error);
      setError("name", { message: info.fieldErrors.name ?? info.message });
      setFocus("name");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="rounded-lg bg-white p-4 shadow">
      <label htmlFor="new-category-name" className="block text-sm font-medium text-gray-700">
        New category name
      </label>
      <div className="mt-1 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <input
            id="new-category-name"
            type="text"
            autoComplete="off"
            className={inputClass}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "new-category-name-error" : undefined}
            {...register("name")}
          />
          {errors.name && (
            <p id="new-category-name-error" role="alert" className="mt-1 text-sm text-red-700">
              {errors.name.message}
            </p>
          )}
        </div>
        <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
          {isSubmitting ? "Adding..." : "Add category"}
        </button>
      </div>
    </form>
  );
}
