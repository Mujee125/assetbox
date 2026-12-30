// The only file that may touch browser storage (ESLint enforces this).
// The token lives in localStorage; the strict CSP is what protects it.
// It is never put in a URL, a log, the query cache or another storage.

export const TOKEN_KEY = "assetbox.token";

// A missing, empty or unreadable value means "no session".
export function get(): string | null {
  try {
    const value = localStorage.getItem(TOKEN_KEY);
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

// Returns false when the browser refuses to store it (blocked or full storage).
export function set(token: string): boolean {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    return true;
  } catch {
    return false;
  }
}

export function clear(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing more can be done if storage is blocked.
  }
}
