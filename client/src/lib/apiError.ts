import { isAxiosError } from "axios";

export const UNAVAILABLE_MESSAGE = "The server may be waking up. Please try again in a moment.";
export const RATE_LIMITED_MESSAGE = "Too many requests, wait a few minutes.";
export const GENERIC_MESSAGE = "Something went wrong. Please try again.";

export type ApiErrorInfo = {
  // unavailable: timeout, network error or 503 (never a reason to log out).
  kind: "unavailable" | "rate_limited" | "other";
  status: number | null;
  code: string | null;
  message: string;
  // Server field errors by field name, for example { email: "Invalid email." }.
  fieldErrors: Record<string, string>;
};

function noFields(): Record<string, string> {
  return Object.create(null) as Record<string, string>;
}

function readEnvelope(data: unknown): { code: string | null; message: string | null; details: unknown } | null {
  if (typeof data !== "object" || data === null) return null;
  const err = (data as { error?: unknown }).error;
  if (typeof err !== "object" || err === null) return null;
  const { code, message, details } = err as Record<string, unknown>;
  return {
    code: typeof code === "string" ? code : null,
    message: typeof message === "string" ? message : null,
    details,
  };
}

function readFieldErrors(details: unknown): Record<string, string> {
  const fields = noFields();
  if (!Array.isArray(details)) return fields;
  for (const item of details) {
    if (typeof item !== "object" || item === null) continue;
    const { path, message } = item as { path?: unknown; message?: unknown };
    // The first message for a field wins.
    if (typeof path === "string" && typeof message === "string" && !(path in fields)) {
      fields[path] = message;
    }
  }
  return fields;
}

// Turns anything thrown by a request into text and data the screens can show.
export function getApiError(error: unknown): ApiErrorInfo {
  const other = { kind: "other", status: null, code: null, message: GENERIC_MESSAGE, fieldErrors: noFields() } as const;
  if (!isAxiosError(error)) return { ...other };
  if (error.code === "ERR_CANCELED") return { ...other };

  const response = error.response;
  if (!response || response.status === 503) {
    return { kind: "unavailable", status: response?.status ?? null, code: null, message: UNAVAILABLE_MESSAGE, fieldErrors: noFields() };
  }
  const { status } = response;
  const envelope = readEnvelope(response.data);
  const code = envelope?.code ?? null;
  if (status === 429) {
    return { kind: "rate_limited", status, code, message: RATE_LIMITED_MESSAGE, fieldErrors: noFields() };
  }
  // Server messages are written for users, but only trusted for 4xx answers.
  const message = status < 500 && envelope?.message ? envelope.message : GENERIC_MESSAGE;
  return { kind: "other", status, code, message, fieldErrors: readFieldErrors(envelope?.details) };
}

// React Query retry rule: never retry a 4xx answer, retry anything else once.
export function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  const { status } = getApiError(error);
  if (status !== null && status >= 400 && status < 500) return false;
  return failureCount < 1;
}
