import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import type { User } from "../auth/authContext";
import { landingPath } from "../auth/landing";
import { useAuth } from "../auth/useAuth";
import { api, type ApiSuccess } from "../lib/api";
import { getApiError } from "../lib/apiError";
import { changePasswordSchema, type ChangePasswordFormValues } from "../schemas/changePassword";

const STORAGE_BLOCKED_MESSAGE =
  "Your browser blocked saving the session. Allow site data for this page and try again.";

const inputClass =
  "mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 aria-[invalid=true]:border-red-600";

export function ChangePasswordPage() {
  const { state, signIn } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const mustChange = state.status === "authenticated" && state.user.mustChangePassword;

  async function onSubmit(values: ChangePasswordFormValues) {
    setFormError(null);
    try {
      // Only these two fields go to the server (its schema is strict).
      const response = await api.post<ApiSuccess<{ token: string; user: User }>>(
        "/auth/change-password",
        { currentPassword: values.currentPassword, newPassword: values.newPassword },
      );
      const { token, user } = response.data.data;
      // The old token stops working after a password change, so swap in the fresh one.
      if (!signIn(token, user)) {
        setFormError(STORAGE_BLOCKED_MESSAGE);
        return;
      }
      navigate(landingPath(user.role), { replace: true });
    } catch (error) {
      const info = getApiError(error);
      let shown = false;
      for (const field of ["currentPassword", "newPassword"] as const) {
        const message = info.fieldErrors[field];
        if (message) {
          setError(field, { message });
          shown = true;
        }
      }
      if (info.fieldErrors.currentPassword) setFocus("currentPassword");
      else if (info.fieldErrors.newPassword) setFocus("newPassword");
      // 429, timeout, network, 503 and anything else: one message above the button.
      if (!shown) setFormError(info.message);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-8">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-blue-600">Change password</h1>
        {mustChange && (
          <p role="status" className="mt-3 rounded bg-yellow-50 p-3 text-sm text-yellow-900">
            You must choose a new password before you can continue.
          </p>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700">
              Current password
            </label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              aria-invalid={errors.currentPassword ? true : undefined}
              aria-describedby={errors.currentPassword ? "currentPassword-error" : undefined}
              {...register("currentPassword")}
            />
            {errors.currentPassword && (
              <p id="currentPassword-error" className="mt-1 text-sm text-red-700">
                {errors.currentPassword.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700">
              New password
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              aria-invalid={errors.newPassword ? true : undefined}
              aria-describedby={errors.newPassword ? "newPassword-error" : "newPassword-hint"}
              {...register("newPassword")}
            />
            <p id="newPassword-hint" className="mt-1 text-xs text-gray-500">
              At least 8 characters.
            </p>
            {errors.newPassword && (
              <p id="newPassword-error" className="mt-1 text-sm text-red-700">
                {errors.newPassword.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
              Confirm new password
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
              {...register("confirmPassword")}
            />
            {errors.confirmPassword && (
              <p id="confirmPassword-error" className="mt-1 text-sm text-red-700">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          {formError && (
            <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : "Change password"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm">
          <Link to="/logout" className="text-gray-600 underline hover:text-gray-900">
            Log out
          </Link>
        </p>
      </div>
    </div>
  );
}
