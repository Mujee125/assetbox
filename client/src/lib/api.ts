import axios, { type AxiosError } from "axios";
import { emitAuthEvent } from "./authEvents";
import * as token from "./token";

const baseURL = import.meta.env.VITE_API_URL as string | undefined;
if (!baseURL) {
  throw new Error("VITE_API_URL is not set. Copy client/.env.example to client/.env.");
}

const LOGIN_PATH = "/auth/login";
// "https://...", "javascript:..." or "//host/...": anything that is not a plain path.
const ABSOLUTE_URL = /^([a-z][a-z\d+.-]*:|\/\/)/i;

export type ApiSuccess<T> = { success: true; data: T; meta?: Record<string, unknown> };

// The one HTTP client of the app. Request paths are always relative ("/auth/me"),
// so the token can only be sent to the configured API.
export const api = axios.create({ baseURL, timeout: 30_000 });

api.interceptors.request.use((config) => {
  if (config.url && ABSOLUTE_URL.test(config.url)) {
    // Axios would send the Authorization header to any host written here.
    return Promise.reject(new Error("Only relative request paths are allowed."));
  }
  const current = token.get();
  if (current) config.headers.set("Authorization", `Bearer ${current}`);
  return config;
});

// Handled once, even when several requests fail together. Login again re-arms it.
let sessionExpiryHandled = false;

export function rearmSessionExpiry(): void {
  sessionExpiryHandled = false;
}

function handleUnauthorized(error: AxiosError): void {
  const current = token.get();
  if (current === null) return; // no session left to end
  // If a newer login happened while this request was in flight, the 401 is about
  // the old token. It must not end the new session.
  if (error.config?.headers.get("Authorization") !== `Bearer ${current}`) return;
  if (sessionExpiryHandled) return;
  sessionExpiryHandled = true;
  token.clear();
  emitAuthEvent("session-expired");
}

function readCode(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const err = (data as { error?: unknown }).error;
  if (typeof err !== "object" || err === null) return null;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    // Timeouts, network errors and 503 have no 401 or 403 here, so the token stays.
    if (axios.isAxiosError(error) && error.response) {
      const { status, data } = error.response;
      const path = (error.config?.url ?? "").split("?")[0];
      if (status === 401 && path !== LOGIN_PATH) handleUnauthorized(error);
      if (status === 403 && readCode(data) === "PASSWORD_CHANGE_REQUIRED") {
        emitAuthEvent("password-change-required");
      }
    }
    return Promise.reject(error);
  },
);
