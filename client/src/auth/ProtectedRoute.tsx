import { Navigate, Outlet, useLocation } from "react-router";
import { LoadingScreen, ServerUnavailableScreen } from "../components/StatusScreens";
import { useAuth } from "./useAuth";

// Wraps every page that needs a signed-in user.
// It never redirects while the session check is still pending.
export function ProtectedRoute({ allowPasswordChange = false }: { allowPasswordChange?: boolean }) {
  const { state, retry } = useAuth();
  const location = useLocation();

  if (state.status === "loading") return <LoadingScreen />;
  if (state.status === "unavailable") {
    return <ServerUnavailableScreen message={state.message} onRetry={retry} />;
  }
  if (state.status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (state.user.mustChangePassword && !allowPasswordChange) {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}
