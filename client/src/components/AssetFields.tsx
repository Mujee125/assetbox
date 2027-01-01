import type { ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import type { Category } from "../lib/categoriesApi";
import { todayPkt } from "../lib/dates";
import { inputClass } from "./styles";

// The fields that create and edit share. The forms pass plain functions and messages,
// so this file does not depend on one form's value type.
export type SharedField = "name" | "categoryId" | "serialNumber" | "purchaseDate" | "purchasePrice";
export type SharedErrors = Partial<Record<SharedField, string | undefined>>;

type ControlProps = {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

type FieldProps = {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string;
  children: (control: ControlProps) => ReactNode;
};

// A label, the control, an optional hint and the error message, linked for screen readers.
export function Field({ id, label, error, hint, children }: FieldProps) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      <div className="mt-1">
        {children({
          id,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy === "" ? undefined : describedBy,
        })}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-gray-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

type AssetFieldsProps = {
  register: (name: SharedField) => UseFormRegisterReturn;
  errors: SharedErrors;
  categories: Category[];
};

export function AssetFields({ register, errors, categories }: AssetFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field id="asset-name" label="Name" error={errors.name}>
          {(control) => <input {...control} type="text" autoComplete="off" className={inputClass} {...register("name")} />}
        </Field>
      </div>
      <Field id="asset-category" label="Category" error={errors.categoryId}>
        {(control) => (
          <select {...control} className={inputClass} {...register("categoryId")}>
            <option value="">Choose a category</option>
            {categories.map((category) => (
              <option key={category.id} value={String(category.id)}>
                {category.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field id="asset-serial" label="Serial number (optional)" error={errors.serialNumber}>
        {(control) => (
          <input {...control} type="text" autoComplete="off" className={inputClass} {...register("serialNumber")} />
        )}
      </Field>
      <Field id="asset-date" label="Purchase date (optional)" error={errors.purchaseDate}>
        {(control) => (
          <input
            {...control}
            type="date"
            max={todayPkt()}
            autoComplete="off"
            className={inputClass}
            {...register("purchaseDate")}
          />
        )}
      </Field>
      <Field
        id="asset-price"
        label="Purchase price (optional)"
        hint="For example 120 or 120.50."
        error={errors.purchasePrice}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={inputClass}
            {...register("purchasePrice")}
          />
        )}
      </Field>
    </div>
  );
}
