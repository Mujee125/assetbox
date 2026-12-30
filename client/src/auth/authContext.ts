import { createContext } from "react";

export type Role = "ADMIN" | "EMPLOYEE";

// Same fields the server returns from /auth/login, /auth/me and /auth/change-password.
export type User = {
  id: number;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
};

export type AuthState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "unavailable"; message: string }
  | { status: "authenticated"; user: User };

export type AuthContextValue = {
  state: AuthState;
  // Shown on the login page, for example after a session expired.
  notice: string | null;
  // Stores the token and the user. Returns false if the browser blocked storage.
  signIn: (token: string, user: User) => boolean;
  signOut: () => void;
  // Tries the /auth/me check again (used by the "server unavailable" screen).
  retry: () => void;
};

export const SESSION_EXPIRED_MESSAGE = "Session expired, please log in again.";

export const AuthContext = createContext<AuthContextValue | null>(null);
