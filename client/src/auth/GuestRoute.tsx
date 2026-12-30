import { Navigate, Outlet, useLocation } from "react-router";
import { LoadingScreen, ServerUnavailableScreen } from "../components/StatusScreens";
import { landingPath, readReturnPath } from "./landing";
import { useAuth } from "./useAuth";

// Wraps /login. Signed-in users are sent on: to the change-password page,
// to the safe return path, or to their landing page.
export function GuestRoute() {
  const { state, retry } = useAuth();
  const location = useLocation();

  if (state.status === "loading") return <LoadingScreen />;
  if (state.status === "unavailable") {
    return <ServerUnavailableScreen message={state.message} onRetry={retry} />;
  }
  if (state.status === "authenticated") {
    if (state.user.mustChangePassword) return <Navigate to="/change-password" replace />;
    const target = readReturnPath(location.state) ?? landingPath(state.user.role);
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
