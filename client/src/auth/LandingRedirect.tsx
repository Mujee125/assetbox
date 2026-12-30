import { Navigate } from "react-router";
import { landingPath } from "./landing";
import { useAuth } from "./useAuth";

// Used for "/" and for unknown URLs.
export function LandingRedirect() {
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;
  return <Navigate to={landingPath(state.user.role)} replace />;
}
