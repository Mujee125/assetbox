import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, rearmSessionExpiry, type ApiSuccess } from "../lib/api";
import { getApiError } from "../lib/apiError";
import { onAuthEvent } from "../lib/authEvents";
import { queryClient } from "../lib/queryClient";
import * as token from "../lib/token";
import {
  AuthContext,
  SESSION_EXPIRED_MESSAGE,
  type AuthContextValue,
  type AuthState,
  type User,
} from "./authContext";

type CheckResult =
  | { kind: "ok"; user: User }
  | { kind: "unauthorized" }
  | { kind: "unavailable"; message: string };

// Asks the server who we are. It never touches React state.
async function checkSession(): Promise<CheckResult> {
  try {
    const response = await api.get<ApiSuccess<User>>("/auth/me");
    return { kind: "ok", user: response.data.data };
  } catch (error) {
    const info = getApiError(error);
    // Only a 401 ends the session. Timeout, network, 503 and others keep the token.
    if (info.status === 401) return { kind: "unauthorized" };
    return { kind: "unavailable", message: info.message };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // With a stored token we start in "loading" (never redirect while the check is pending).
  const [state, setState] = useState<AuthState>(() =>
    token.get() ? { status: "loading" } : { status: "anonymous" },
  );
  const [notice, setNotice] = useState<string | null>(null);
  // Each check gets a number. A late answer from an older check is ignored.
  const run = useRef(0);

  // Applies the answer of a check to the state.
  const apply = useCallback((myRun: number, result: CheckResult) => {
    if (myRun !== run.current) return;
    if (result.kind === "ok") {
      setState({ status: "authenticated", user: result.user });
    } else if (result.kind === "unauthorized") {
      token.clear();
      queryClient.clear();
      setNotice(SESSION_EXPIRED_MESSAGE);
      setState({ status: "anonymous" });
    } else {
      setState({ status: "unavailable", message: result.message });
    }
  }, []);

  // Starts a check. State changes only happen later, in the .then callback.
  const start = useCallback(() => {
    run.current += 1;
    const myRun = run.current;
    rearmSessionExpiry();
    void checkSession().then((result) => apply(myRun, result));
  }, [apply]);

  // Used by the retry button and by the storage event.
  const load = useCallback(() => {
    if (!token.get()) {
      run.current += 1;
      setState({ status: "anonymous" });
      return;
    }
    setState({ status: "loading" });
    start();
  }, [start]);

  useEffect(() => {
    // The starting state already matches the token, so only the request is needed here.
    if (token.get()) start();

    const offExpired = onAuthEvent("session-expired", () => {
      run.current += 1;
      queryClient.clear();
      setNotice(SESSION_EXPIRED_MESSAGE);
      setState({ status: "anonymous" });
    });

    const offPasswordRequired = onAuthEvent("password-change-required", () => {
      setState((previous) =>
        previous.status === "authenticated"
          ? { status: "authenticated", user: { ...previous.user, mustChangePassword: true } }
          : previous,
      );
    });

    // Fires in the OTHER tabs when the token changes (login, logout, expiry).
    function onStorage(event: StorageEvent) {
      if (event.key !== null && event.key !== token.TOKEN_KEY) return;
      queryClient.clear();
      setNotice(null);
      load();
    }
    window.addEventListener("storage", onStorage);

    return () => {
      run.current += 1;
      offExpired();
      offPasswordRequired();
      window.removeEventListener("storage", onStorage);
    };
  }, [start, load]);

  const signIn = useCallback((newToken: string, user: User): boolean => {
    if (!token.set(newToken)) return false;
    run.current += 1;
    rearmSessionExpiry();
    queryClient.clear();
    setNotice(null);
    setState({ status: "authenticated", user });
    return true;
  }, []);

  const signOut = useCallback(() => {
    run.current += 1;
    token.clear();
    queryClient.clear();
    setNotice(null);
    setState({ status: "anonymous" });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ state, notice, signIn, signOut, retry: load }),
    [state, notice, signIn, signOut, load],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
