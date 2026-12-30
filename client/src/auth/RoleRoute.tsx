import { Navigate, Outlet } from "react-router";
import type { Role } from "./authContext";
import { landingPath } from "./landing";
import { useAuth } from "./useAuth";

// Convenience only: the server is the real authority for every role rule.
export function RoleRoute({ role }: { role: Role }) {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;
  if (state.user.role !== role) return <Navigate to={landingPath(state.user.role)} replace />;
  return <Outlet />;
}
