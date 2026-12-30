import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { User } from "../auth/authContext";
import { useAuth } from "../auth/useAuth";
import { api, type ApiSuccess } from "../lib/api";
import { getApiError } from "../lib/apiError";
import { loginSchema, type LoginFormValues } from "../schemas/auth";

const INVALID_LOGIN_MESSAGE = "Invalid email or password.";
const STORAGE_BLOCKED_MESSAGE =
  "Your browser blocked saving the session. Allow site data for this page and try again.";

const inputClass =
  "mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 aria-[invalid=true]:border-red-600";

export function LoginPage() {
  const { signIn, notice } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);
    try {
      const response = await api.post<ApiSuccess<{ token: string; user: User }>>(
        "/auth/login",
        values,
      );
      const { token, user } = response.data.data;
      // On success the route guard moves the user on, so nothing else happens here.
      if (!signIn(token, user)) setFormError(STORAGE_BLOCKED_MESSAGE);
    } catch (error) {
      const info = getApiError(error);
      if (info.status === 401) {
        // Same text for a wrong password and an unknown email.
        setFormError(INVALID_LOGIN_MESSAGE);
        resetField("password");
        setFocus("password");
        return;
      }
      // Server field errors (400) go under the matching field.
      let shown = false;
      for (const field of ["email", "password"] as const) {
        const message = info.fieldErrors[field];
        if (message) {
          setError(field, { message });
          shown = true;
        }
      }
      // Timeout, network, 503, 429 and anything else: one message above the button.
      if (!shown) setFormError(info.message);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-8">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-blue-600">AssetBox</h1>
        <p className="mt-1 text-sm text-gray-600">Log in to continue.</p>

        {notice && (
          <p role="status" className="mt-4 rounded bg-yellow-50 p-3 text-sm text-yellow-900">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className={inputClass}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...register("email")}
            />
            {errors.email && (
              <p id="email-error" className="mt-1 text-sm text-red-700">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...register("password")}
            />
            {errors.password && (
              <p id="password-error" className="mt-1 text-sm text-red-700">
                {errors.password.message}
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
            {isSubmitting ? "Logging in..." : "Log in"}
          </button>
        </form>
      </div>
    </div>
  );
}
